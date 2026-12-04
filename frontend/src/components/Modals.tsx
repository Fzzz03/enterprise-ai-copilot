"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { createClaim, uploadPolicyPdf } from "@/lib/api";

export function UploadPdfModal({
  open,
  onClose,
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  onUploaded: (msg: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const res = await uploadPolicyPdf(file);
      onUploaded(`Indexed ${res.filename} (${res.indexed_chunks} chunks)`);
      setFile(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-[#141824] border border-white/10 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Upload Policy PDF</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          type="file"
          accept=".pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer"
        />

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!file || loading}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white cursor-pointer"
          >
            {loading ? "Indexing…" : "Index into Qdrant"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function NewClaimModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (claimId: string) => void;
}) {
  const [claimId, setClaimId] = useState("CLM-6001");
  const [name, setName] = useState("");
  const [tier, setTier] = useState("Silver");
  const [incidentType, setIncidentType] = useState("Basement Flood");
  const [amount, setAmount] = useState(38000);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await createClaim({
        claim_id: claimId,
        policyholder_name: name,
        tier,
        incident_type: incidentType,
        claimed_amount_inr: Number(amount),
        adjuster_notes: notes,
      });
      onCreated(res.claim_id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save claim");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-[#141824] border border-white/10 p-5 space-y-3 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Add New Claim</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            required
            value={claimId}
            onChange={(e) => setClaimId(e.target.value)}
            placeholder="CLM-6001"
            className="rounded-lg bg-[#0b0d12] border border-white/10 px-3 py-2 text-xs text-white"
          />
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            className="rounded-lg bg-[#0b0d12] border border-white/10 px-3 py-2 text-xs text-white"
          >
            <option value="Bronze">Bronze</option>
            <option value="Silver">Silver</option>
            <option value="Gold">Gold</option>
          </select>
        </div>

        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Policyholder Name (e.g. Riya Sharma)"
          className="w-full rounded-lg bg-[#0b0d12] border border-white/10 px-3 py-2 text-xs text-white"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <input
            required
            value={incidentType}
            onChange={(e) => setIncidentType(e.target.value)}
            placeholder="Incident Type"
            className="rounded-lg bg-[#0b0d12] border border-white/10 px-3 py-2 text-xs text-white"
          />
          <input
            required
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            placeholder="Amount (INR)"
            className="rounded-lg bg-[#0b0d12] border border-white/10 px-3 py-2 text-xs text-white"
          />
        </div>

        <textarea
          required
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Adjuster notes…"
          className="w-full rounded-lg bg-[#0b0d12] border border-white/10 px-3 py-2 text-xs text-white"
        />

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white cursor-pointer"
          >
            {loading ? "Saving…" : "Save Claim"}
          </button>
        </div>
      </form>
    </div>
  );
}

