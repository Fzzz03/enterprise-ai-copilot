"use client";

import {
  Activity,
  FileUp,
  Plus,
  PlusCircle,
  Shield,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { HealthStatus, UserRole } from "@/types/copilot";

interface SidebarProps {
  threadId: string;
  userRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  onNewSession: () => void;
  health: HealthStatus | null;
  onOpenUpload: () => void;
  onOpenNewClaim: () => void;
}

const ROLE_META: Record<UserRole, { label: string; desc: string }> = {
  claims_officer: {
    label: "Claims Officer",
    desc: "Inspect claims & propose payouts ≤ ₹1,00,000",
  },
  viewer: {
    label: "Viewer (Read-Only)",
    desc: "Restricted from executive docs & write actions",
  },
  executive: {
    label: "Executive",
    desc: "Full policy access & high-value payout approval",
  },
};

export function Sidebar({
  threadId,
  userRole,
  onRoleChange,
  onNewSession,
  health,
  onOpenUpload,
  onOpenNewClaim,
}: SidebarProps) {
  return (
    <aside className="w-64 shrink-0 border-r border-zinc-800/80 bg-[#0d0d10] flex flex-col h-full">
      <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-zinc-100">
              Enterprise Copilot
            </div>
            <div className="text-[10px] text-zinc-500">
              Claims · Hybrid RAG · MCP
            </div>
          </div>
        </div>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
          v{health?.version ?? "2.3"}
        </span>
      </div>

      <div className="p-3">
        <button
          onClick={onNewSession}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Investigation
        </button>
      </div>

      <div className="px-3 space-y-4 flex-1 overflow-y-auto">
        <div className="rounded-lg bg-zinc-900/60 border border-zinc-800/80 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <UserCheck className="w-3 h-3 text-zinc-400" />
              Role (ACL)
            </span>
            <span className="text-[10px] font-mono text-zinc-500">
              #{threadId}
            </span>
          </div>

          <select
            value={userRole}
            onChange={(e) => onRoleChange(e.target.value as UserRole)}
            className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-600"
          >
            <option value="claims_officer">Claims Officer</option>
            <option value="viewer">Viewer (Read-Only)</option>
            <option value="executive">Executive</option>
          </select>

          <p className="text-[11px] text-zinc-500 leading-snug">
            {ROLE_META[userRole].desc}
          </p>
        </div>

        <div className="space-y-1">
          <div className="px-1.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Knowledge & Data
          </div>
          <button
            onClick={onOpenUpload}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-300 hover:text-white hover:bg-zinc-900 transition cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5 text-zinc-400" />
            <span>Upload Policy PDF</span>
          </button>
          <button
            onClick={onOpenNewClaim}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-zinc-300 hover:text-white hover:bg-zinc-900 transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-zinc-400" />
            <span>Add New Claim</span>
          </button>
        </div>

        <div className="rounded-lg bg-zinc-900/40 border border-zinc-800/70 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
            <Shield className="w-3.5 h-3.5" />
            Security Guards Active
          </div>
          <p className="text-[11px] text-zinc-500 leading-snug">
            OWASP injection filter, Qdrant RBAC ACL &amp; HITL approval gate.
          </p>
        </div>
      </div>

      <div className="p-3 pb-14 border-t border-zinc-800/80 bg-[#0a0a0d]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
            <Activity className="w-3 h-3" />
            Runtime
          </span>
          <span className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                health ? "bg-emerald-400" : "bg-rose-500"
              }`}
            />
            <span className={health ? "text-emerald-400" : "text-rose-400"}>
              {health ? "Connected" : "Offline"}
            </span>
          </span>
        </div>

        {health ? (
          <div className="space-y-1 text-[11px] font-mono text-zinc-400">
            <div className="flex justify-between">
              <span className="text-zinc-500">Vector</span>
              <span className="text-zinc-300">
                {health.qdrant_mode} ({health.indexed_chunks})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Model</span>
              <span className="text-zinc-300 truncate max-w-[140px]">
                {health.llm_model}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">State</span>
              <span className="text-zinc-300">{health.checkpointer_mode}</span>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-zinc-500">
            Start FastAPI on port 8000.
          </p>
        )}
      </div>
    </aside>
  );
}
