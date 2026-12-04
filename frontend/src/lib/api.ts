import type { ActionDetails, CitationItem, HealthStatus, UserRole } from "@/types/copilot";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE?.replace(/\/$/, "") || "http://localhost:8000";

export async function fetchHealth(): Promise<HealthStatus | null> {
  try {
    const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}

export interface StreamCallbacks {
  onStatus: (message: string) => void;
  onPaused: (payload: {
    message?: string;
    action_details?: ActionDetails | null;
    citations?: CitationItem[];
  }) => void;
  onDone: (payload: {
    final_answer: string;
    citations: CitationItem[];
    rewrite_count: number;
    llm_mode?: string;
    hallucination_grounded?: boolean | null;
  }) => void;
  onError: (message: string) => void;
}

export async function streamChat(
  threadId: string,
  userQuery: string,
  userRole: UserRole,
  callbacks: StreamCallbacks,
): Promise<void> {
  const params = new URLSearchParams({
    thread_id: threadId,
    user_query: userQuery,
    user_role: userRole,
  });

  const res = await fetch(`${API_BASE}/chat/stream?${params.toString()}`, {
    method: "GET",
    headers: { Accept: "text/event-stream" },
  });

  if (!res.ok || !res.body) {
    throw new Error(`API error (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      const payload = JSON.parse(jsonStr);
      if (payload.event === "status") {
        callbacks.onStatus(payload.message ?? "Working…");
      } else if (payload.event === "paused") {
        callbacks.onPaused(payload);
      } else if (payload.event === "done") {
        callbacks.onDone(payload);
      } else if (payload.event === "error") {
        callbacks.onError(payload.message ?? "Unknown streaming error");
      }
    }
  }
}

export async function approveAction(threadId: string, approve: boolean) {
  const res = await fetch(`${API_BASE}/approve-action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ thread_id: threadId, approve }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Approval failed (${res.status})`);
  }
  return res.json();
}

export async function uploadPolicyPdf(file: File) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/upload-pdf`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Upload failed (${res.status})`);
  }
  return res.json() as Promise<{ status: string; filename: string; indexed_chunks: number }>;
}

export async function createClaim(payload: {
  claim_id: string;
  policyholder_name: string;
  tier: string;
  incident_type: string;
  claimed_amount_inr: number;
  adjuster_notes: string;
}) {
  const res = await fetch(`${API_BASE}/claims`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Save failed (${res.status})`);
  }
  return res.json() as Promise<{ status: string; claim_id: string }>;
}

