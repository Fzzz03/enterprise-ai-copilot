import logging
from typing import Any

import mlflow

from src.config import settings

logger = logging.getLogger(__name__)


def _setup_mlflow(experiment_name: str) -> bool:
    try:
        mlflow.set_tracking_uri(settings.MLFLOW_TRACKING_URI)
        mlflow.set_experiment(experiment_name)
        return True
    except Exception as exc:
        logger.warning(
            "MLflow unavailable at %s (%s); skipping logging.",
            settings.MLFLOW_TRACKING_URI,
            exc,
        )
        return False


def log_chat_interaction(
    thread_id: str,
    user_role: str,
    status: str,
    llm_mode: str,
    latency_ms: float,
    rewrite_count: int,
    citations_count: int,
    hallucination_grounded: Any,
    hallucination_retries: int,
) -> None:
    if not _setup_mlflow("enterprise-ai-copilot-live"):
        return
    try:
        with mlflow.start_run(run_name=f"chat-{thread_id}"):
            mlflow.log_params(
                {
                    "thread_id": thread_id,
                    "user_role": user_role,
                    "status": status,
                    "llm_mode": llm_mode,
                    "llm_model": settings.LLM_MODEL,
                }
            )
            metrics: dict[str, float] = {
                "latency_ms": float(latency_ms),
                "rewrite_count": float(rewrite_count),
                "citations_count": float(citations_count),
                "hallucination_retries": float(hallucination_retries),
            }
            if hallucination_grounded is not None:
                metrics["hallucination_grounded"] = 1.0 if hallucination_grounded else 0.0
            mlflow.log_metrics(metrics)
    except Exception as exc:
        logger.warning("Failed to log chat run to MLflow: %s", exc)


def log_eval_suite_run(
    metrics: dict[str, float],
    params: dict[str, Any],
    failures: list[dict[str, Any]],
) -> None:
    if not _setup_mlflow("enterprise-ai-copilot-evals"):
        return
    try:
        with mlflow.start_run(run_name="eval-suite-50-cases"):
            mlflow.log_params(params)
            mlflow.log_metrics(metrics)
            mlflow.log_dict({"failures": failures}, "eval_failures.json")
        logger.info("MLflow Eval Run logged to %s", settings.MLFLOW_TRACKING_URI)
    except Exception as exc:
        logger.warning("Failed to log eval suite to MLflow: %s", exc)
