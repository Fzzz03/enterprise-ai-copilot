from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    OPENAI_API_KEY: str = "your-api-key-here"
    OPENAI_BASE_URL: str | None = None
    LLM_MODEL: str = "gpt-4o-mini"
    LLM_TIMEOUT_SECONDS: int = Field(default=20, ge=1)

    QDRANT_URL: str = "http://localhost:6333"
    USE_IN_MEMORY_QDRANT: bool = False
    QDRANT_FALLBACK_IN_MEMORY: bool = True
    COLLECTION_NAME: str = "enterprise_policies_2026"
    EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    POSTGRES_DSN: str = (
        "postgresql://copilot_user:copilot_password@localhost:5432/enterprise_claims"
    )
    MLFLOW_TRACKING_URI: str = "http://localhost:5001"

    MAX_REWRITE_RETRIES: int = Field(default=2, ge=0)
    MAX_HALLUCINATION_RETRIES: int = Field(default=1, ge=0)
    MAX_PAYOUT_LIMIT_INR: int = Field(default=100_000, ge=1)

    @property
    def has_valid_llm_key(self) -> bool:
        key = self.OPENAI_API_KEY.strip()
        return bool(
            key
            and key != "your-api-key-here"
            and not key.startswith("sk-placeholder")
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
