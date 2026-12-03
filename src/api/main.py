import asyncio
import concurrent.futures
import json
import re
import time
from pathlib import Path
from typing import Any

import psycopg
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from src.agent.copilot_graph import EnterpriseCopilotWorkflow, format_citations
from src.config import settings
from src.observability.mlflow_tracker import log_chat_interaction
from src.rag.hybrid_retriever import HybridRAGEngine
from src.rag.pdf_ingestor import ingest_policy_pdfs

app = FastAPI(
    title="Enterprise Multi-Agent Copilot (Hybrid RAG + LangGraph + MCP)",
    version="2.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

rag_engine = HybridRAGEngine(use_in_memory_qdrant=settings.USE_IN_MEMORY_QDRANT)
pdf_chunks = ingest_policy_pdfs("data/policies")
if pdf_chunks:
    rag_engine.index_corpus(pdf_chunks)
else:
    rag_engine.index_corpus()

copilot = EnterpriseCopilotWorkflow(rag_engine=rag_engine)


class ChatRequest(BaseModel):
    thread_id: str = Field(..., example="session-101")
    user_query: str = Field(
        ...,
        example="Check claim CLM-4092 flood coverage and create ticket for 45000 INR",
    )
    user_role: str = Field(default="claims_officer", example="claims_officer")


class ApprovalRequest(BaseModel):
    thread_id: str = Field(..., example="session-101")
    approve: bool = Field(..., example=True)


class CitationItem(BaseModel):
    clause_code: str
    title: str = ""
    source_doc: str = ""
    text: str = ""
    rerank_score: float = 0.0


class CopilotResponse(BaseModel):
    thread_id: str
    status: str
    final_answer: str | None
    citations: list[CitationItem]
    rewrite_count: int
    latency_ms: float
    action_details: dict[str, Any] | None = None
    llm_mode: str = "fallback"
    hallucination_grounded: bool | None = None
    hallucination_retries: int = 0


class CreateClaimRequest(BaseModel):
    claim_id: str = Field(..., example="CLM-6001")
    policyholder_name: str = Field(..., example="Riya Sharma")
    tier: str = Field(default="Silver", example="Silver")
    incident_type: str = Field(..., example="Basement Flood")
    claimed_amount_inr: int = Field(..., gt=0, example=38000)
    adjuster_notes: str = Field(
        ..., example="125mm rainfall logged. Pump invoice attached."
    )


def _initial_state(user_query: str, user_role: str) -> dict[str, Any]:
    return {
        "user_query": user_query,
        "active_query": user_query,
        "user_role": user_role,
        "claim_id": None,
        "claim_record": None,
        "retrieved_chunks": [],
        "retrieval_relevant": False,
        "rewrite_count": 0,
        "requires_write_action": False,
        "proposed_payout_inr": None,
        "human_approved": False,
        "mcp_write_result": None,
        "final_answer": "",
        "citations": [],
        "llm_mode": copilot.llm_mode,
        "hallucination_grounded": True,
        "hallucination_reason": "",
        "hallucination_retries": 0,
    }


def _build_action_details(result: dict[str, Any], user_role: str) -> dict[str, Any]:
    claim = result.get("claim_record") or {}
    return {
        "action": "create_payout_ticket",
        "claim_id": result.get("claim_id"),
        "policyholder_name": claim.get("policyholder_name"),
        "tier": claim.get("tier"),
        "incident_type": claim.get("incident_type"),
        "proposed_payout_inr": result.get("proposed_payout_inr"),
        "requested_by_role": user_role,
        "prompt_injection_blocked": bool(claim.get("prompt_injection_blocked", False)),
    }


def _log_and_build_response(
    background_tasks: BackgroundTasks,
    *,
    thread_id: str,
    user_role: str,
    status: str,
    final_answer: str,
    citations: list[dict[str, Any]],
    result: dict[str, Any],
    latency_ms: float,
    action_details: dict[str, Any] | None = None,
    hallucination_grounded: bool | None = None,
    hallucination_retries: int = 0,
) -> CopilotResponse:
    llm_mode = result.get("llm_mode", copilot.llm_mode)
    rewrite_count = result.get("rewrite_count", 0)
    background_tasks.add_task(
        log_chat_interaction,
        thread_id=thread_id,
        user_role=user_role,
        status=status,
        llm_mode=llm_mode,
        latency_ms=latency_ms,
        rewrite_count=rewrite_count,
        citations_count=len(citations),
        hallucination_grounded=hallucination_grounded,
        hallucination_retries=hallucination_retries,
    )
    return CopilotResponse(
        thread_id=thread_id,
        status=status,
        final_answer=final_answer,
        citations=citations,
        rewrite_count=rewrite_count,
        latency_ms=latency_ms,
        action_details=action_details,
        llm_mode=llm_mode,
        hallucination_grounded=hallucination_grounded,
        hallucination_retries=hallucination_retries,
    )


@app.post("/chat", response_model=CopilotResponse)
async def chat_endpoint(req: ChatRequest, background_tasks: BackgroundTasks):
    start = time.perf_counter()
    config = {"configurable": {"thread_id": req.thread_id}}
    initial_state = _initial_state(req.user_query, req.user_role)

    result = copilot.graph.invoke(initial_state, config=config)
    snapshot = copilot.graph.get_state(config)
    latency_ms = round((time.perf_counter() - start) * 1000, 2)

    if snapshot.next and "execute_mcp_write" in snapshot.next:
        return _log_and_build_response(
            background_tasks,
            thread_id=req.thread_id,
            user_role=req.user_role,
            status="PAUSED_FOR_HUMAN_APPROVAL",
            final_answer=(
                f"Action requires human confirmation: Create payout ticket for "
                f"Claim `{result.get('claim_id')}` of `{result.get('proposed_payout_inr')} INR`. "
                f"Call POST `/approve-action` with `approve=true` to proceed."
            ),
            citations=format_citations(result.get("retrieved_chunks", [])),
            result=result,
            latency_ms=latency_ms,
            action_details=_build_action_details(result, req.user_role),
            hallucination_grounded=None,
            hallucination_retries=0,
        )

    return _log_and_build_response(
        background_tasks,
        thread_id=req.thread_id,
        user_role=req.user_role,
        status="COMPLETED",
        final_answer=result.get("final_answer", ""),
        citations=result.get("citations", []),
        result=result,
        latency_ms=latency_ms,
        hallucination_grounded=result.get("hallucination_grounded"),
        hallucination_retries=result.get("hallucination_retries", 0),
    )


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "version": "2.3.0",
        "qdrant_mode": rag_engine.qdrant_mode,
        "checkpointer_mode": copilot.checkpointer_mode,
        "indexed_chunks": len(rag_engine.corpus),
        "llm_mode": copilot.llm_mode,
        "llm_model": settings.LLM_MODEL,
        "mlflow_uri": settings.MLFLOW_TRACKING_URI,
    }


@app.get("/chat/stream")
async def chat_stream_endpoint(
    thread_id: str, user_query: str, user_role: str = "claims_officer"
):
    async def event_generator():
        try:
            yield f"data: {json.dumps({'event': 'status', 'message': 'Searching policy documents...'})}\n\n"
            await asyncio.sleep(0.1)

            config = {"configurable": {"thread_id": thread_id}}
            initial_state = _initial_state(user_query, user_role)

            yield f"data: {json.dumps({'event': 'status', 'message': 'Running AI workflow and hallucination check...'})}\n\n"
            await asyncio.sleep(0.1)

            loop = asyncio.get_running_loop()
            with concurrent.futures.ThreadPoolExecutor() as pool:
                result = await loop.run_in_executor(
                    pool, lambda: copilot.graph.invoke(initial_state, config=config)
                )

            snapshot = copilot.graph.get_state(config)

            if snapshot.next and "execute_mcp_write" in snapshot.next:
                action_details = _build_action_details(result, user_role)
                yield f"data: {json.dumps({'event': 'paused', 'message': 'Awaiting human approval...', 'action_details': action_details})}\n\n"
            else:
                yield f"data: {json.dumps({'event': 'status', 'message': 'Synthesizing grounded answer...'})}\n\n"
                await asyncio.sleep(0.1)
                done_payload = {
                    "event": "done",
                    "final_answer": result.get("final_answer", ""),
                    "citations": format_citations(result.get("retrieved_chunks", [])),
                    "rewrite_count": result.get("rewrite_count", 0),
                    "llm_mode": result.get("llm_mode", copilot.llm_mode),
                    "hallucination_grounded": result.get("hallucination_grounded"),
                }
                yield f"data: {json.dumps(done_payload)}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'event': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.post("/approve-action", response_model=CopilotResponse)
async def approve_action_endpoint(req: ApprovalRequest, background_tasks: BackgroundTasks):
    start = time.perf_counter()
    config = {"configurable": {"thread_id": req.thread_id}}
    snapshot = copilot.graph.get_state(config)

    if not snapshot.next:
        raise HTTPException(
            status_code=400, detail="No pending action on this thread_id."
        )

    copilot.graph.update_state(config, {"human_approved": req.approve})
    result = copilot.graph.invoke(None, config=config)
    latency_ms = round((time.perf_counter() - start) * 1000, 2)

    return _log_and_build_response(
        background_tasks,
        thread_id=req.thread_id,
        user_role=result.get("user_role", "unknown"),
        status="COMPLETED_AFTER_APPROVAL",
        final_answer=result.get("final_answer", ""),
        citations=result.get("citations", []),
        result=result,
        latency_ms=latency_ms,
        hallucination_grounded=result.get("hallucination_grounded"),
        hallucination_retries=result.get("hallucination_retries", 0),
    )


@app.post("/upload-pdf")
async def upload_pdf_endpoint(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only .pdf files are supported.")

    safe_name = Path(file.filename).name
    dest_dir = Path("data/policies")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / safe_name

    content = await file.read()
    dest_path.write_bytes(content)

    chunks = ingest_policy_pdfs("data/policies")
    rag_engine.index_corpus(chunks)
    return {
        "status": "indexed",
        "filename": safe_name,
        "indexed_chunks": len(rag_engine.corpus),
    }


@app.post("/claims")
async def create_claim_endpoint(req: CreateClaimRequest):
    cid = req.claim_id.strip().upper()
    if not re.match(r"^CLM-\d{4}$", cid):
        raise HTTPException(
            status_code=400, detail="claim_id must match CLM-XXXX (e.g. CLM-6001)."
        )

    try:
        with psycopg.connect(settings.POSTGRES_DSN) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO claims (claim_id, policyholder_name, tier, incident_type, claimed_amount_inr, status, adjuster_notes)
                    VALUES (%s, %s, %s, %s, %s, 'UNDER_REVIEW', %s)
                    ON CONFLICT (claim_id) DO UPDATE SET
                        policyholder_name = EXCLUDED.policyholder_name,
                        tier = EXCLUDED.tier,
                        incident_type = EXCLUDED.incident_type,
                        claimed_amount_inr = EXCLUDED.claimed_amount_inr,
                        adjuster_notes = EXCLUDED.adjuster_notes
                    """,
                    (
                        cid,
                        req.policyholder_name,
                        req.tier,
                        req.incident_type,
                        req.claimed_amount_inr,
                        req.adjuster_notes,
                    ),
                )
                conn.commit()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Database error: {exc}")

    return {"status": "saved", "claim_id": cid}
