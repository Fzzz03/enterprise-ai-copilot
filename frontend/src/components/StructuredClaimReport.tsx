"use client";

import {
  CheckCircle2,
  FileCheck2,
  Receipt,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { MarkdownContent } from "@/components/MarkdownContent";

interface ParsedClaimReport {
  claimId: string;
  policyholder: string;
  tier: string;
  incident: string;
  claimedAmount: string;
  claimStatus: string;
  clauseCode?: string;
  policyText?: string;
  sourceDoc?: string;
  mcpStatus?: string;
  mcpData?: Record<string, string | number>;
}

function parsePythonDict(raw: string): Record<string, string | number> | undefined {
  const result: Record<string, string | number> = {};
  const pairRegex = /'([^']+)'\s*:\s*(?:'([^']*)'|(\d+(?:\.\d+)?))/g;
  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(raw)) !== null) {
    const key = match[1];
    const strVal = match[2];
    const numVal = match[3];
    result[key] = strVal !== undefined ? strVal : Number(numVal);
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function tryParseStructuredReport(content: string): ParsedClaimReport | null {
  const claimMatch = content.match(
    /Claim\s+`?([A-Z]+-\d+)`?\s*\(([^)]+)\):\s*Tier\s+`?([^`,]+)`?,\s*Incident\s+`?([^`,]+)`?,\s*Claimed\s+`?([^`,]+)`?,\s*Status\s+`?([A-Z_]+)`?\.?/i,
  );
  if (!claimMatch) return null;

  const policyMatch = content.match(
    /Grounded Policy Rule\s*\[([^\]]+)\]:\s*([\s\S]*?)(?:\(Source:\s*`?([^)`]+)`?\))?(?=\n\n|\nMCP Tool Execution|$)/i,
  );
  const mcpMatch = content.match(
    /MCP Tool Execution:\s*`?([A-Z_]+)`?\s*[—-]\s*(\{[\s\S]*\})/i,
  );

  return {
    claimId: claimMatch[1],
    policyholder: claimMatch[2].trim(),
    tier: claimMatch[3].trim(),
    incident: claimMatch[4].trim(),
    claimedAmount: claimMatch[5].trim(),
    claimStatus: claimMatch[6].trim(),
    clauseCode: policyMatch?.[1]?.trim(),
    policyText: policyMatch?.[2]?.trim(),
    sourceDoc: policyMatch?.[3]?.trim(),
    mcpStatus: mcpMatch?.[1]?.trim(),
    mcpData: mcpMatch?.[2] ? parsePythonDict(mcpMatch[2]) : undefined,
  };
}

export function StructuredClaimReport({ content }: { content: string }) {
  const report = tryParseStructuredReport(content);
  if (!report) {
    return <MarkdownContent content={content} />;
  }

  const isSuccess = report.mcpStatus?.toUpperCase() === "SUCCESS";

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-zinc-300" />
            <span className="text-sm font-semibold text-white">
              {report.claimId}
            </span>
            <span className="text-xs text-zinc-400">· {report.policyholder}</span>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
            {report.claimStatus}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/70 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
              Tier
            </div>
            <div className="text-xs font-medium text-zinc-200 mt-0.5">
              {report.tier}
            </div>
          </div>
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/70 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
              Incident
            </div>
            <div className="text-xs font-medium text-zinc-200 mt-0.5">
              {report.incident}
            </div>
          </div>
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/70 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">
              Claimed
            </div>
            <div className="text-xs font-mono font-semibold text-white mt-0.5">
              {report.claimedAmount}
            </div>
          </div>
        </div>
      </div>

      {report.policyText && (
        <div className="rounded-xl bg-zinc-900/50 border border-zinc-800/80 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Grounded Policy Rule
            </span>
            {report.clauseCode && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">
                {report.clauseCode}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">
            {report.policyText}
          </p>
          {report.sourceDoc && (
            <div className="text-[11px] font-mono text-zinc-500">
              Source: {report.sourceDoc}
            </div>
          )}
        </div>
      )}

      {report.mcpStatus && (
        <div
          className={`rounded-xl border p-4 space-y-2.5 ${
            isSuccess
              ? "bg-emerald-500/[0.06] border-emerald-500/30"
              : "bg-rose-500/[0.06] border-rose-500/30"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
              {isSuccess ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400" />
              )}
              MCP Payout Ticket Executed
            </span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                isSuccess
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {report.mcpStatus}
            </span>
          </div>

          {report.mcpData && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {report.mcpData.ticket_id && (
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/70 px-3 py-2">
                  <div className="text-[10px] text-zinc-500 flex items-center gap-1">
                    <Receipt className="w-3 h-3" />
                    Ticket ID
                  </div>
                  <div className="text-xs font-mono font-semibold text-emerald-300 mt-0.5">
                    {String(report.mcpData.ticket_id)}
                  </div>
                </div>
              )}
              {report.mcpData.claim_id && (
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/70 px-3 py-2">
                  <div className="text-[10px] text-zinc-500">Claim ID</div>
                  <div className="text-xs font-mono text-zinc-200 mt-0.5">
                    {String(report.mcpData.claim_id)}
                  </div>
                </div>
              )}
              {report.mcpData.approved_amount_inr !== undefined && (
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/70 px-3 py-2">
                  <div className="text-[10px] text-zinc-500">Approved Amount</div>
                  <div className="text-xs font-mono font-semibold text-white mt-0.5">
                    ₹{Number(report.mcpData.approved_amount_inr).toLocaleString()}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

