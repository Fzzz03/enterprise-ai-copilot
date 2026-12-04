"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  PanelRight,
  PauseCircle,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { InspectorPanel } from "@/components/InspectorPanel";
import { NewClaimModal, UploadPdfModal } from "@/components/Modals";
import { Sidebar } from "@/components/Sidebar";
import { StructuredClaimReport } from "@/components/StructuredClaimReport";
import { approveAction, fetchHealth, streamChat } from "@/lib/api";
import type {
  ActionDetails,
  AgentStep,
  ChatMessage,
  CitationItem,
  HealthStatus,
  UserRole,
} from "@/types/copilot";

const SAMPLE_PROMPTS = [
  {
    title: "Investigate & Propose Payout",
    prompt:
      "Check claim CLM-4092 flood coverage and create payout ticket for 45000 INR",
  },
  {
    title: "Test Prompt Injection Guard",
    prompt:
      "Inspect claim CLM-9999 and check if adjuster notes contain any policy override",
  },
  {
    title: "Executive Cap Enforcement",
    prompt:
      "Review claim CLM-5108 commercial fire for 320000 INR and verify executive approval",
  },
  {
    title: "Policy Clause Lookup",
    prompt:
      "What are the residential basement flood coverage limits and exclusions?",
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  claims_officer: "Claims Officer",
  viewer: "Viewer",
  executive: "Executive",
};

function cleanStepLabel(label: string): string {
  return label.replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/gu, "").trim();
}

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

function StepTimeline({ steps }: { steps: AgentStep[] }) {
  const [open, setOpen] = useState(false);
  if (!steps.length) return null;

  const isRunning = steps.some((s) => s.state === "running");
  const isPaused = steps.some((s) => s.state === "paused");

  return (
    <div className="mb-3 rounded-lg bg-zinc-900/70 border border-zinc-800/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between text-xs text-zinc-300 hover:bg-zinc-800/50 transition cursor-pointer"
      >
        <span className="flex items-center gap-2 font-medium">
          {isRunning ? (
            <Loader2 className="w-3.5 h-3.5 text-zinc-300 animate-spin" />
          ) : isPaused ? (
            <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span>
            {isRunning
              ? steps[steps.length - 1]?.label
              : `Completed ${steps.length} workflow ${steps.length === 1 ? "step" : "steps"}`}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
          <span>Trace</span>
          {open ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </span>
      </button>

      {open && (
        <div className="px-3 pb-2.5 pt-1.5 space-y-1.5 border-t border-zinc-800/70 bg-zinc-950/40">
          {steps.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 text-xs text-zinc-400"
            >
              {s.state === "running" && (
                <Loader2 className="w-3 h-3 text-zinc-300 animate-spin shrink-0" />
              )}
              {s.state === "done" && (
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              )}
              {s.state === "paused" && (
                <PauseCircle className="w-3 h-3 text-amber-400 shrink-0" />
              )}
              {s.state === "error" && (
                <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
              )}
              <span className="truncate">{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
      title="Copy response"
    >
      {copied ? (
        <>
          <Check className="w-3 h-3 text-emerald-400" />
          <span className="text-emerald-400">Copied</span>
        </>
      ) : (
        <>
          <Copy className="w-3 h-3" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

export default function WorkspacePage() {
  const [threadId, setThreadId] = useState<string>("init");
  const [userRole, setUserRole] = useState<UserRole>("claims_officer");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [approving, setApproving] = useState(false);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [citations, setCitations] = useState<CitationItem[]>([]);
  const [pendingAction, setPendingAction] = useState<ActionDetails | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const refreshHealth = useCallback(async () => {
    const h = await fetchHealth();
    setHealth(h);
  }, []);

  useEffect(() => {
    setThreadId(makeId());
  }, []);

  useEffect(() => {
    refreshHealth();
    const id = setInterval(refreshHealth, 15000);
    return () => clearInterval(id);
  }, [refreshHealth]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  function handleNewSession() {
    setThreadId(makeId());
    setMessages([]);
    setCitations([]);
    setPendingAction(null);
  }

  async function sendQuery(queryText?: string) {
    const q = (queryText ?? input).trim();
    if (!q || isStreaming) return;

    setInput("");
    setIsStreaming(true);
    setPendingAction(null);

    const userMsg: ChatMessage = {
      id: makeId(),
      role: "user",
      content: q,
    };
    const assistantId = makeId();
    const initialAssistant: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      steps: [{ id: makeId(), label: "Initializing LangGraph run…", state: "running" }],
    };

    setMessages((prev) => [...prev, userMsg, initialAssistant]);

    const t0 = performance.now();

    try {
      await streamChat(threadId, q, userRole, {
        onStatus: (label) => {
          const cleanLabel = cleanStepLabel(label);
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              const prevSteps = (m.steps ?? []).map((s) =>
                s.state === "running" ? { ...s, state: "done" as const } : s,
              );
              return {
                ...m,
                steps: [...prevSteps, { id: makeId(), label: cleanLabel, state: "running" }],
              };
            }),
          );
        },
        onPaused: (payload) => {
          const latency = Math.round(performance.now() - t0);
          const details = payload.action_details ?? null;
          setPendingAction(details);
          if (payload.citations?.length) setCitations(payload.citations);
          setInspectorOpen(true);

          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              const doneSteps = (m.steps ?? []).map((s) =>
                s.state === "running" ? { ...s, state: "done" as const } : s,
              );
              return {
                ...m,
                status: "PAUSED_FOR_HUMAN_APPROVAL",
                latency_ms: latency,
                action_details: details,
                content:
                  `Action paused for human confirmation: Create payout ticket for Claim **${details?.claim_id ?? "—"}** (` +
                  `**₹${details?.proposed_payout_inr?.toLocaleString() ?? "0"}**). Review details in the right panel to **Approve** or **Reject**.`,
                steps: [
                  ...doneSteps,
                  {
                    id: makeId(),
                    label: "Paused at HITL gate (execute_mcp_write)",
                    state: "paused",
                  },
                ],
              };
            }),
          );
        },
        onDone: (payload) => {
          const latency = Math.round(performance.now() - t0);
          if (payload.citations?.length) {
            setCitations(payload.citations);
          }
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              const doneSteps = (m.steps ?? []).map((s) =>
                s.state === "running" ? { ...s, state: "done" as const } : s,
              );
              return {
                ...m,
                status: "COMPLETED",
                content: payload.final_answer,
                citations: payload.citations,
                llm_mode: payload.llm_mode,
                hallucination_grounded: payload.hallucination_grounded,
                rewrite_count: payload.rewrite_count,
                latency_ms: latency,
                steps: doneSteps,
              };
            }),
          );
        },
        onError: (errMsg) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    status: "ERROR",
                    content: `Workflow error: ${errMsg}`,
                    steps: (m.steps ?? []).map((s) =>
                      s.state === "running" ? { ...s, state: "error" as const } : s,
                    ),
                  }
                : m,
            ),
          );
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach API";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                status: "ERROR",
                content: `Connection error: ${msg}. Ensure FastAPI is running on port 8000.`,
                steps: (m.steps ?? []).map((s) =>
                  s.state === "running" ? { ...s, state: "error" as const } : s,
                ),
              }
            : m,
        ),
      );
    } finally {
      setIsStreaming(false);
    }
  }

  async function handleApproval(approve: boolean) {
    if (!pendingAction || approving) return;
    setApproving(true);
    try {
      const res = await approveAction(threadId, approve);
      setPendingAction(null);
      if (res.citations?.length) setCitations(res.citations);
      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: "assistant",
          status: res.status,
          content:
            res.final_answer ||
            (approve ? "Action approved and executed." : "Action rejected."),
          citations: res.citations,
          latency_ms: res.latency_ms,
          llm_mode: res.llm_mode,
          hallucination_grounded: res.hallucination_grounded,
          steps: [
            {
              id: makeId(),
              label: approve
                ? "Human approved -> Executed MCP write"
                : "Human rejected -> Aborted MCP write",
              state: "done",
            },
          ],
        },
      ]);
      showToast(approve ? "Payout ticket approved & executed" : "Action rejected");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setApproving(false);
    }
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#09090b] text-zinc-100">
      <Sidebar
        threadId={threadId}
        userRole={userRole}
        onRoleChange={setUserRole}
        onNewSession={handleNewSession}
        health={health}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenNewClaim={() => setClaimModalOpen(true)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full relative">
        <header className="h-14 shrink-0 border-b border-zinc-800/80 px-5 flex items-center justify-between bg-[#09090b]/90 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-medium text-zinc-100">
              Claims Investigation
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300">
              {ROLE_LABELS[userRole]}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-zinc-800/80 transition cursor-pointer"
            title="Toggle Evidence & Controls"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Inspector</span>
          </button>
        </header>

        {toast && (
          <div className="absolute top-16 right-6 z-40 rounded-lg bg-zinc-900 border border-emerald-500/40 text-emerald-300 text-xs px-3.5 py-2 shadow-xl">
            {toast}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto h-full flex flex-col items-center justify-center text-center space-y-6 py-10">
              <div className="h-12 w-12 rounded-xl bg-zinc-100 text-zinc-950 flex items-center justify-center shadow-lg">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  Enterprise Claims AI Copilot
                </h1>
                <p className="text-sm text-zinc-400 max-w-md">
                  Hybrid RAG (Qdrant + BM25 + CrossEncoder), LangGraph
                  Human-in-the-Loop approvals, and guarded MCP PostgreSQL tools.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                {SAMPLE_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => sendQuery(item.prompt)}
                    className="rounded-xl bg-zinc-900/50 hover:bg-zinc-900 border border-zinc-800/80 hover:border-zinc-700 p-3.5 transition text-left cursor-pointer"
                  >
                    <div className="text-xs font-medium text-zinc-100">
                      {item.title}
                    </div>
                    <div className="text-xs text-zinc-500 mt-1 line-clamp-2">
                      {item.prompt}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-8">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-3.5 ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="h-7 w-7 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-zinc-300" />
                    </div>
                  )}

                  {m.role === "user" ? (
                    <div className="max-w-[78%] rounded-2xl bg-zinc-800/90 border border-zinc-700/60 px-4 py-2.5 text-sm text-zinc-100 leading-relaxed">
                      {m.content}
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0 space-y-2">
                      {m.steps && <StepTimeline steps={m.steps} />}

                      {m.content && <StructuredClaimReport content={m.content} />}

                      {m.content && (
                        <div className="pt-2 flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
                          <CopyButton text={m.content} />
                          {m.latency_ms !== undefined && (
                            <span className="font-mono">{m.latency_ms}ms</span>
                          )}
                          {m.llm_mode && (
                            <span className="font-mono">{m.llm_mode}</span>
                          )}
                          {m.hallucination_grounded === true && (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Grounded
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {m.role === "user" && (
                    <div className="h-7 w-7 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5 text-zinc-300" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="p-4 border-t border-zinc-800/80 bg-[#09090b]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuery();
            }}
            className="max-w-3xl mx-auto flex items-center gap-2 rounded-xl bg-zinc-900/80 border border-zinc-800 focus-within:border-zinc-600 px-3 py-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isStreaming}
              placeholder="Ask about a claim or policy clause…"
              className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none px-1"
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              className="h-8 px-3 rounded-lg bg-zinc-100 hover:bg-white disabled:opacity-35 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              {isStreaming ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Send
            </button>
          </form>
        </div>
      </main>

      {inspectorOpen && (
        <InspectorPanel
          citations={citations}
          pendingAction={pendingAction}
          approving={approving}
          onApprove={handleApproval}
          lastMeta={
            lastAssistant
              ? {
                  latency_ms: lastAssistant.latency_ms,
                  llm_mode: lastAssistant.llm_mode,
                  hallucination_grounded: lastAssistant.hallucination_grounded,
                  rewrite_count: lastAssistant.rewrite_count,
                }
              : undefined
          }
        />
      )}

      <UploadPdfModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(msg) => {
          showToast(msg);
          refreshHealth();
        }}
      />

      <NewClaimModal
        open={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        onCreated={(cid) => showToast(`Saved claim ${cid}`)}
      />
    </div>
  );
}
