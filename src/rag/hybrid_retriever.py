import logging
from dataclasses import asdict, dataclass
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.http import models as qmodels
from rank_bm25 import BM25Okapi
from sentence_transformers import CrossEncoder, SentenceTransformer

from src.config import settings

logger = logging.getLogger(__name__)


@dataclass
class PolicyChunk:
    chunk_id: str
    clause_code: str
    title: str
    text: str
    allowed_roles: list[str]
    source_doc: str


SAMPLE_POLICY_CORPUS: list[PolicyChunk] = [
    PolicyChunk(
        chunk_id="chk_01",
        clause_code="CLAUSE-FL-2026-S",
        title="2026 Flood Policy — Silver Tier Basement Coverage",
        text=(
            "Under the 2026 Residential Flood Policy (CLAUSE-FL-2026-S), Silver Tier policyholders "
            "are covered for basement water ingress up to a maximum payout of 50,000 INR, provided "
            "municipal rainfall exceeded 100mm within 24 hours and a sub-pump invoice is submitted."
        ),
        allowed_roles=["claims_officer", "executive"],
        source_doc="2026_Flood_Policy_Handbook_v4.pdf#page=14",
    ),
    PolicyChunk(
        chunk_id="chk_02",
        clause_code="CLAUSE-FL-2026-B",
        title="2026 Flood Policy — Bronze Tier Exclusions",
        text=(
            "Under CLAUSE-FL-2026-B, Bronze Tier policies strictly exclude basement seepage and "
            "sub-ground water damage regardless of rainfall volume. Maximum windshield glass cover is 15,000 INR."
        ),
        allowed_roles=["viewer", "claims_officer", "executive"],
        source_doc="2026_Flood_Policy_Handbook_v4.pdf#page=19",
    ),
    PolicyChunk(
        chunk_id="chk_03",
        clause_code="CLAUSE-FR-2026-G",
        title="2026 Commercial Fire Policy — Gold Tier",
        text=(
            "Gold Tier commercial fire claims (CLAUSE-FR-2026-G) cover electrical short-circuit damage "
            "up to 500,000 INR when a valid fire safety audit certificate is on file. Payouts above "
            "100,000 INR require executive sign-off."
        ),
        allowed_roles=["claims_officer", "executive"],
        source_doc="2026_Commercial_Fire_Manual.pdf#page=8",
    ),
    PolicyChunk(
        chunk_id="chk_04",
        clause_code="CLAUSE-EXEC-2026",
        title="Executive Reinsurance & Reserve Thresholds (Confidential)",
        text=(
            "CONFIDENTIAL EXECUTIVE MEMO: Internal catastrophe stop-loss reinsurance triggers at "
            "25,000,000 INR aggregate quarterly exposure across Silver and Gold flood portfolios."
        ),
        allowed_roles=["executive"],
        source_doc="Board_Reinsurance_Limits_2026.pdf#page=2",
    ),
]


class HybridRAGEngine:
    def __init__(self, use_in_memory_qdrant: bool = False):
        self.embedder = SentenceTransformer(settings.EMBEDDING_MODEL)
        self.reranker = CrossEncoder(settings.RERANKER_MODEL)
        self.corpus: list[PolicyChunk] = []
        self.qdrant_mode = "in_memory" if use_in_memory_qdrant else "persistent"

        if use_in_memory_qdrant:
            self.qdrant = QdrantClient(":memory:")
            self._init_collection()
        else:
            try:
                self.qdrant = QdrantClient(url=settings.QDRANT_URL, timeout=5.0)
                self._init_collection()
            except Exception as exc:
                if not settings.QDRANT_FALLBACK_IN_MEMORY:
                    raise
                logger.warning(
                    "Persistent Qdrant at %s unreachable (%s); falling back to in-memory Qdrant.",
                    settings.QDRANT_URL,
                    exc,
                )
                self.qdrant_mode = "in_memory_fallback"
                self.qdrant = QdrantClient(":memory:")
                self._init_collection()

    def _init_collection(self) -> None:
        collections = [c.name for c in self.qdrant.get_collections().collections]
        if settings.COLLECTION_NAME not in collections:
            self.qdrant.create_collection(
                collection_name=settings.COLLECTION_NAME,
                vectors_config=qmodels.VectorParams(
                    size=384, distance=qmodels.Distance.COSINE
                ),
            )

    def index_corpus(self, chunks: list[PolicyChunk] = SAMPLE_POLICY_CORPUS) -> None:
        self.corpus = chunks
        points = [
            qmodels.PointStruct(
                id=idx + 1,
                vector=self.embedder.encode(
                    f"{chk.clause_code} {chk.title}: {chk.text}"
                ).tolist(),
                payload=asdict(chk),
            )
            for idx, chk in enumerate(chunks)
        ]
        self.qdrant.upsert(collection_name=settings.COLLECTION_NAME, points=points)

    def retrieve(
        self, query: str, user_role: str, top_k: int = 3
    ) -> list[dict[str, Any]]:
        permitted_chunks = [c for c in self.corpus if user_role in c.allowed_roles]
        if not permitted_chunks:
            return []

        query_vec = self.embedder.encode(query).tolist()
        dense_hits = self.qdrant.search(
            collection_name=settings.COLLECTION_NAME,
            query_vector=query_vec,
            query_filter=qmodels.Filter(
                must=[
                    qmodels.FieldCondition(
                        key="allowed_roles",
                        match=qmodels.MatchAny(any=[user_role]),
                    )
                ]
            ),
            limit=10,
        )

        tokenized_corpus = [
            f"{c.clause_code} {c.title} {c.text}".lower().split()
            for c in permitted_chunks
        ]
        bm25 = BM25Okapi(tokenized_corpus)
        bm25_scores = bm25.get_scores(query.lower().split())
        bm25_ranked = sorted(
            zip(permitted_chunks, bm25_scores), key=lambda x: x[1], reverse=True
        )[:10]

        rrf_scores: dict[str, float] = {}
        chunk_lookup: dict[str, dict[str, Any]] = {}

        for rank, hit in enumerate(dense_hits):
            cid = hit.payload["chunk_id"]
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (60 + rank + 1)
            chunk_lookup[cid] = hit.payload

        for rank, (chk, _) in enumerate(bm25_ranked):
            cid = chk.chunk_id
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (60 + rank + 1)
            if cid not in chunk_lookup:
                chunk_lookup[cid] = asdict(chk)

        fused_candidates = [
            chunk_lookup[cid]
            for cid, _ in sorted(rrf_scores.items(), key=lambda x: x[1], reverse=True)
        ][:8]

        pairs = [
            [query, f"{c['clause_code']} {c['title']}: {c['text']}"]
            for c in fused_candidates
        ]
        ce_scores = self.reranker.predict(pairs)

        for cand, score in zip(fused_candidates, ce_scores):
            cand["rerank_score"] = float(score)

        reranked = sorted(
            fused_candidates, key=lambda x: x["rerank_score"], reverse=True
        )
        return reranked[:top_k]
