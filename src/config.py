from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    OPENAI_API_KEY: str = "your-api-key-here"
    OPENAI_BASE_URL: Optional[str] = None
    LLM_MODEL: str = "gpt-4o-mini"
    LLM_TIMEOUT_SECONDS: int = 20

    QDRANT_URL: str = "http://localhost:6333"
    USE_IN_MEMORY_QDRANT: bool = False
    QDRANT_FALLBACK_IN_MEMORY: bool = True
    COLLECTION_NAME: str = "enterprise_policies_2026"

    POSTGRES_DSN: str = (
        "postgresql://copilot_user:copilot_password@localhost:5432/enterprise_claims"
    )
    MLFLOW_TRACKING_URI: str = "http://localhost:5001"

    EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    MAX_REWRITE_RETRIES: int = 2
    MAX_HALLUCINATION_RETRIES: int = 1
    MAX_PAYOUT_LIMIT_INR: int = 100000

    @property
    def has_valid_llm_key(self) -> bool:
        key = (self.OPENAI_API_KEY or "").strip()
        return bool(key and key != "your-api-key-here" and not key.startswith("sk-placeholder"))


settings = Settings()
