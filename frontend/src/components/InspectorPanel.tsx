"use client";

import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { ActionDetails, CitationItem } from "@/types/copilot";

interface InspectorPanelProps {
  citations: CitationItem[];
  pendingAction: ActionDetails | null;
  approving: boolean;
  onApprove: (approve: boolean) => void;
  lastMeta?: {
    latency_ms?: number;
    llm_mode?: string;
    hallucination_grounded?: boolean | null;
    rewrite_count?: number;
  };
}

export function InspectorPanel({
  citations,
  pendingAction,
  approving,
  onApprove,
  lastMeta,
}: InspectorPanelProps) {
  return (
    <aside className="w-80 xl:w-96 shrink-0 border-l border-zinc-800/80 bg-[#0d0d10] flex flex-col h-full">
      <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <BookOpen className="w-3.5 h-3.5 text-zinc-400" />
          Evidence &amp; Controls
        </div>
        {citations.length > 0 && (
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
            {citations.length} cited
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {pendingAction && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/[0.06] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  Human Approval Required
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Execution paused before MCP database write.
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-zinc-950 border border-zinc-800 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Claim ID</span>
                <span className="font-mono text-zinc-100">
                  {pendingAction.claim_id ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Policyholder</span>
                <span className="text-zinc-200">
                  {pendingAction.policyholder_name ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Tier · Incident</span>
                <span className="text-zinc-200">
                  {pendingAction.tier ?? "—"} · {pendingAction.incident_type ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Proposed Payout</span>
                <span className="font-mono font-semibold text-amber-300">
                  ₹{pendingAction.proposed_payout_inr?.toLocaleString() ?? "0"}
                </span>
              </div>
              {pendingAction.prompt_injection_blocked && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded px-2 py-1">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  Prompt injection sanitized
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={approving}
                onClick={() => onApprove(true)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve
              </button>
              <button
                disabled={approving}
                onClick={() => onApprove(false)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-zinc-800 hover:bg-rose-600/90 disabled:opacity-50 text-zinc-200 hover:text-white text-xs font-medium transition cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </button>
            </div>
          </div>
        )}

        {lastMeta && (lastMeta.latency_ms !== undefined || lastMeta.llm_mode) && (
          <div className="rounded-lg bg-zinc-900/50 border border-zinc-800/80 p-3 space-y-2">
            <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Last Run Telemetry
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md bg-zinc-950 border border-zinc-800/60 p-2">
                <div className="text-[10px] text-zinc-500">Latency</div>
                <div className="font-mono text-zinc-200 mt-0.5">
                  {lastMeta.latency_ms ?? "—"} ms
                </div>
              </div>
              <div className="rounded-md bg-zinc-950 border border-zinc-800/60 p-2">
                <div className="text-[10px] text-zinc-500">Grounding</div>
                <div className="font-mono text-zinc-200 mt-0.5">
                  {lastMeta.hallucination_grounded === true
                    ? "Verified"
                    : lastMeta.hallucination_grounded === false
                      ? "Warning"
                      : "Pending"}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Retrieved Policy Clauses
          </div>

          {citations.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
              Ask about a claim or policy clause to inspect Hybrid RAG citations
              and reranker scores.
            </div>
          ) : (
            citations.map((c, idx) => (
              <div
                key={`${c.clause_code}-${idx}`}
                className="rounded-lg bg-zinc-900/50 border border-zinc-800/80 p-3 space-y-1.5 hover:border-zinc-700 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                    <FileText className="w-3.5 h-3.5 text-zinc-400" />
                    {c.clause_code}
                  </span>
                  {typeof c.rerank_score === "number" && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                      logit {c.rerank_score.toFixed(2)}
                    </span>
                  )}
                </div>
                {c.source_doc && (
                  <div className="text-[11px] font-mono text-zinc-500 truncate">
                    {c.source_doc}
                  </div>
                )}
                {c.text && (
                  <p className="text-xs text-zinc-400 leading-relaxed line-clamp-4">
                    {c.text}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
