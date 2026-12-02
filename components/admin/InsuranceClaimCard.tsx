"use client";

import { useCallback, useEffect, useState } from "react";
import { Umbrella, Loader2, Pencil, Trash2, Plus, FileText } from "lucide-react";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { canEdit, isSuperAdmin } from "@/lib/adminPermissions";
import DatePicker from "@/components/ui/DatePicker";
import { CLAIM_STATUS_META, ClaimStatus, InsuranceClaim, rupees, fmtDate, mediaUrl } from "@/lib/losses";

const inputCls = "w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none bg-white";
const labelCls = "block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5";
const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

type Form = Record<"claimNumber" | "insurer" | "policyNumber" | "surveyorName" | "surveyorPhone" | "claimedAmount" | "approvedAmount" | "paidAmount" | "filedDate" | "paidDate" | "rejectionReason" | "notes", string> & { status: ClaimStatus };

const toForm = (c?: InsuranceClaim | null, prefill?: { insurer?: string; policyNumber?: string } | null): Form => ({
  claimNumber: c?.claimNumber ?? "",
  insurer: c?.insurer ?? prefill?.insurer ?? "",
  policyNumber: c?.policyNumber ?? prefill?.policyNumber ?? "",
  surveyorName: c?.surveyorName ?? "",
  surveyorPhone: c?.surveyorPhone ?? "",
  claimedAmount: c?.claimedAmount != null ? String(c.claimedAmount) : "",
  approvedAmount: c?.approvedAmount != null ? String(c.approvedAmount) : "",
  paidAmount: c?.paidAmount != null ? String(c.paidAmount) : "",
  filedDate: c?.filedDate?.slice(0, 10) ?? "",
  paidDate: c?.paidDate?.slice(0, 10) ?? "",
  rejectionReason: c?.rejectionReason ?? "",
  notes: c?.notes ?? "",
  status: c?.status ?? "filed",
});

// The insurance claim for one loss record: file it, move it through survey /
// approval, record the payout (which lands on the loss as a recovery).
export default function InsuranceClaimCard({ lossId, onChanged }: { lossId: string; onChanged: () => void }) {
  const [claim, setClaim] = useState<InsuranceClaim | null>(null);
  const [prefill, setPrefill] = useState<{ insurer?: string; policyNumber?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>(toForm());
  const [files, setFiles] = useState<File[]>([]);
  const editable = canEdit("lossManagement");

  const load = useCallback(() => {
    setLoading(true);
    lossesApi.claimForLoss(lossId)
      .then(({ data }) => { setClaim(data.data); setPrefill(data.prefill); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [lossId]);
  useEffect(() => { load(); }, [load]);

  const start = () => { setForm(toForm(claim, prefill)); setFiles([]); setEditing(true); };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    files.forEach((f) => fd.append("files", f));
    setSaving(true);
    try {
      if (claim) await lossesApi.updateClaim(claim._id, fd);
      else { fd.append("lossRecordId", lossId); await lossesApi.createClaim(fd); }
      toast.success(claim ? "Claim updated" : "Claim filed");
      setEditing(false);
      load();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err, "Failed to save claim"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!claim || !window.confirm("Delete this claim? Any payout it added to the loss is removed too.")) return;
    try {
      await lossesApi.deleteClaim(claim._id);
      toast.success("Claim deleted");
      load();
      onChanged();
    } catch (err) { toast.error(errMsg(err, "Failed to delete claim")); }
  };

  const meta = claim ? CLAIM_STATUS_META[claim.status] : null;

  return (
    <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-[#0F0F1A] flex items-center gap-2"><Umbrella size={15} /> Insurance Claim</h2>
        {!loading && !editing && editable && (
          claim ? (
            <div className="flex gap-2">
              <button onClick={start} className="flex items-center gap-1 text-xs font-semibold text-[#1E40AF]"><Pencil size={12} /> Update</button>
              {isSuperAdmin() && <button onClick={remove} className="flex items-center gap-1 text-xs font-semibold text-[#B91C1C]"><Trash2 size={12} /> Delete</button>}
            </div>
          ) : (
            <button onClick={start} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
              <Plus size={12} /> File Claim
            </button>
          )
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[#9090A8]"><Loader2 size={14} className="animate-spin" /> Loading…</div>
      ) : editing ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={labelCls}>Status</label>
              <select value={form.status} onChange={set("status")} className={inputCls}>
                {(Object.keys(CLAIM_STATUS_META) as ClaimStatus[]).map((s) => <option key={s} value={s}>{CLAIM_STATUS_META[s].label}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Claim Number</label><input value={form.claimNumber} onChange={set("claimNumber")} className={inputCls} /></div>
            <div><label className={labelCls}>Insurer</label><input value={form.insurer} onChange={set("insurer")} className={inputCls} /></div>
            <div><label className={labelCls}>Policy Number</label><input value={form.policyNumber} onChange={set("policyNumber")} className={inputCls} /></div>
            <div><label className={labelCls}>Surveyor</label><input value={form.surveyorName} onChange={set("surveyorName")} className={inputCls} /></div>
            <div><label className={labelCls}>Surveyor Phone</label><input value={form.surveyorPhone} onChange={set("surveyorPhone")} className={inputCls} /></div>
            <div><label className={labelCls}>Filed On</label><DatePicker value={form.filedDate} onChange={(v) => setForm((f) => ({ ...f, filedDate: v || "" }))} placeholder="Today" /></div>
            <div><label className={labelCls}>Claimed (₹)</label><input type="number" min={0} value={form.claimedAmount} onChange={set("claimedAmount")} className={inputCls} /></div>
            <div><label className={labelCls}>Approved (₹)</label><input type="number" min={0} value={form.approvedAmount} onChange={set("approvedAmount")} className={inputCls} /></div>
            {form.status === "paid" && (
              <>
                <div><label className={labelCls}>Paid by Insurer (₹) *</label><input type="number" min={1} value={form.paidAmount} onChange={set("paidAmount")} className={inputCls} /></div>
                <div><label className={labelCls}>Paid On</label><DatePicker value={form.paidDate} onChange={(v) => setForm((f) => ({ ...f, paidDate: v || "" }))} placeholder="Today" /></div>
              </>
            )}
            {form.status === "rejected" && (
              <div className="sm:col-span-2"><label className={labelCls}>Rejection Reason *</label><input value={form.rejectionReason} onChange={set("rejectionReason")} className={inputCls} /></div>
            )}
            <div className="sm:col-span-2"><label className={labelCls}>Notes</label><input value={form.notes} onChange={set("notes")} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Documents (claim form, survey report…)</label>
              <input type="file" multiple accept="image/*,application/pdf" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))} className="text-sm" />
            </div>
          </div>
          {form.status === "paid" && <p className="text-xs text-[#065F46]">The payout is added to this loss as an insurance recovery.</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditing(false)} className="px-4 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A]">Cancel</button>
            <button onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-[#E8540A] text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5">
              {saving && <Loader2 size={12} className="animate-spin" />} {claim ? "Save" : "File Claim"}
            </button>
          </div>
        </div>
      ) : !claim ? (
        <p className="text-sm text-[#9090A8]">No claim filed.{prefill?.insurer ? ` Insurer on RC: ${prefill.insurer}.` : ""}</p>
      ) : (
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            {meta && <span className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span>}
            <span className="text-[#4A4A6A]">{claim.insurer || "Insurer not set"}{claim.claimNumber ? ` · ${claim.claimNumber}` : ""}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[["Claimed", claim.claimedAmount], ["Approved", claim.approvedAmount], ["Paid", claim.status === "paid" ? claim.paidAmount : undefined]].map(([l, v]) => (
              <div key={l as string} className="bg-[#F8F9FC] rounded-xl p-2.5">
                <p className="font-bold text-[#0F0F1A]">{v != null ? rupees(v as number) : "—"}</p>
                <p className="text-[10px] text-[#9090A8] uppercase tracking-wider">{l as string}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#9090A8]">
            Filed {fmtDate(claim.filedDate)}
            {claim.surveyorName ? ` · Surveyor ${claim.surveyorName}${claim.surveyorPhone ? ` (${claim.surveyorPhone})` : ""}` : ""}
            {claim.status === "rejected" && claim.rejectionReason ? ` · Rejected: ${claim.rejectionReason}` : ""}
          </p>
          {(claim.documents?.length ?? 0) > 0 && (
            <div className="flex gap-2 flex-wrap">
              {claim.documents!.map((u, i) => (
                <a key={u} href={mediaUrl(u)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-[#1E40AF]">
                  <FileText size={12} /> Document {i + 1}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
