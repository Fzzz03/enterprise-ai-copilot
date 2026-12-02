import logging
import re
from pathlib import Path

from pypdf import PdfReader

from src.rag.hybrid_retriever import PolicyChunk

logger = logging.getLogger(__name__)


def infer_allowed_roles(filename: str) -> list[str]:
    lower = filename.lower()
    if any(k in lower for k in ["board", "exec", "confidential", "reinsurance"]):
        return ["executive"]
    if any(k in lower for k in ["general", "bronze", "public", "sop"]):
        return ["viewer", "claims_officer", "executive"]
    return ["claims_officer", "executive"]


def _split_text_with_overlap(
    text: str, chunk_size: int = 650, overlap: int = 120
) -> list[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + chunk_size)
        if end < len(cleaned):
            last_period = cleaned.rfind(". ", start + chunk_size // 2, end)
            if last_period != -1:
                end = last_period + 1
        piece = cleaned[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(cleaned):
            break
        start = max(end - overlap, start + 1)
    return chunks


def _extract_clause_and_title(
    chunk_text: str, filename: str, page_num: int, idx: int
) -> tuple[str, str]:
    clause_match = re.search(r"(CLAUSE-[A-Z0-9-]+)", chunk_text)
    clause_code = (
        clause_match.group(1)
        if clause_match
        else f"DOC-{Path(filename).stem[:8].upper()}-P{page_num}-C{idx}"
    )
    first_sentence = chunk_text.split(".")[0].strip()
    title = (
        first_sentence[:90]
        if first_sentence
        else f"{Path(filename).stem} (Page {page_num})"
    )
    return clause_code, title


def ingest_policy_pdfs(
    pdf_dir: str = "data/policies",
    chunk_size: int = 650,
    overlap: int = 120,
) -> list[PolicyChunk]:
    base = Path(pdf_dir)
    if not base.exists():
        logger.warning("Policy PDF directory %s does not exist.", pdf_dir)
        return []

    pdf_files = sorted(base.glob("*.pdf"))
    all_chunks: list[PolicyChunk] = []
    counter = 1

    for pdf_path in pdf_files:
        reader = PdfReader(str(pdf_path))
        roles = infer_allowed_roles(pdf_path.name)

        for page_idx, page in enumerate(reader.pages, start=1):
            raw_text = page.extract_text() or ""
            page_chunks = _split_text_with_overlap(
                raw_text, chunk_size=chunk_size, overlap=overlap
            )
            for c_idx, text in enumerate(page_chunks, start=1):
                clause_code, title = _extract_clause_and_title(
                    text, pdf_path.name, page_idx, c_idx
                )
                chunk_roles = (
                    ["viewer", "claims_officer", "executive"]
                    if "CLAUSE-FL-2026-B" in text
                    else roles
                )
                all_chunks.append(
                    PolicyChunk(
                        chunk_id=f"pdf_chk_{counter:04d}",
                        clause_code=clause_code,
                        title=title,
                        text=text,
                        allowed_roles=chunk_roles,
                        source_doc=f"{pdf_path.name}#page={page_idx}",
                    )
                )
                counter += 1

    logger.info(
        "Ingested %d chunks from %d PDF files in %s",
        len(all_chunks),
        len(pdf_files),
        pdf_dir,
    )
    return all_chunks
