export type UserRole = "claims_officer" | "viewer" | "executive";

export interface HealthStatus {
  status: string;
  version: string;
  qdrant_mode: string;
  checkpointer_mode: string;
  indexed_chunks: number;
  llm_mode: string;
  llm_model: string;
  mlflow_uri: string;
}

export interface CitationItem {
  clause_code: string;
  title?: string;
  source_doc?: string;
  text?: string;
  rerank_score?: number;
}

export interface ActionDetails {
  action: string;
  claim_id?: string | null;
  policyholder_name?: string | null;
  tier?: string | null;
  incident_type?: string | null;
  proposed_payout_inr?: number | null;
  requested_by_role?: string | null;
  prompt_injection_blocked?: boolean;
}

export interface AgentStep {
  id: string;
  label: string;
  state: "running" | "done" | "paused" | "error";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
  steps?: AgentStep[];
  citations?: CitationItem[];
  action_details?: ActionDetails | null;
  latency_ms?: number;
  llm_mode?: string;
  hallucination_grounded?: boolean | null;
  rewrite_count?: number;
}

