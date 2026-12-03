"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft, Loader2, Pencil, Trash2, Plus, X, FileText, Car, User, CalendarDays, Ban, RotateCcw, Wrench,
} from "lucide-react";
import InsuranceClaimCard from "@/components/admin/InsuranceClaimCard";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import LossPaymentLinks from "@/components/admin/LossPaymentLinks";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { canEdit, isSuperAdmin } from "@/lib/adminPermissions";
import LossStatusBadge from "@/components/admin/LossStatusBadge";
import DatePicker from "@/components/ui/DatePicker";
import {
  LossRecord, RECOVERY_SOURCES, RECOVERY_MODES, SOURCE_LABEL, typeLabel, rupees, fmtDate, lossCost, mediaUrl,
  vehicleOf, bookingOf, bookingHref, recoveryModeLabel, whatsappReminderLink, needsMatchCheck,
} from "@/lib/losses";

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string; code?: string } } })?.response?.data?.message || fallback;
const errCode = (err: unknown) => (err as { response?: { data?: { code?: string } } })?.response?.data?.code;

const card = "bg-white rounded-2xl border border-[#E4E5EF] p-5";
const inputCls = "w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none bg-white";
const labelCls = "block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5";

export default function LossDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [r, setR] = useState<LossRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [showWriteOff, setShowWriteOff] = useState(false);
  const [rec, setRec] = useState({ amount: "", source: "customer", mode: "upi", date: "", note: "" });
  const [recFile, setRecFile] = useState<File | null>(null);
  const [reason, setReason] = useState("");

  const [remindersOn, setRemindersOn] = useState(false);
  const [reminding, setReminding] = useState(false);
  const superAdmin = isSuperAdmin();
  const editable = canEdit("lossManagement");

  const load = useCallback(() => {
    setLoading(true);
    lossesApi.get(id)
      .then(({ data }) => setR(data.data))
      .catch(() => toast.error("Failed to load loss record"))
      .finally(() => setLoading(false));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    lossesApi.reminderConfig().then(({ data }) => setRemindersOn(!!data.data?.configured)).catch(() => {});
  }, []);

  const sendReminder = async () => {
    if (!r) return;
    if (!window.confirm(`Send the payment reminder on WhatsApp to ${r.userId?.name ?? "this customer"} (${rupees(r.outstanding)})?`)) return;
    setReminding(true);
    try {
      await lossesApi.remind(r._id);
      toast.success("Reminder sent on WhatsApp");
      load();
    } catch (err) {
      const msg = errMsg(err, "Failed to send reminder");
      const link = whatsappReminderLink(r);
      if (link && window.confirm(`${msg}\n\nOpen WhatsApp with the message instead?`)) window.open(link, "_blank", "noopener,noreferrer");
      else toast.error(msg);
    } finally { setReminding(false); }
  };

  const addRecovery = async (allowExcess = false) => {
    if (!r) return;
    const fd = new FormData();
    Object.entries(rec).forEach(([k, v]) => v && fd.append(k, v));
    if (recFile) fd.append("screenshot", recFile);
    if (allowExcess) fd.append("allowExcess", "true");
    setBusy(true);
    try {
      await lossesApi.addRecovery(r._id, fd);
      toast.success("Recovery recorded");
      setShowRecovery(false);
      setRec({ amount: "", source: "customer", mode: "upi", date: "", note: "" });
      setRecFile(null);
      load();
    } catch (err) {
      if (errCode(err) === "EXCESS_RECOVERY" && superAdmin && !allowExcess) {
        if (window.confirm(`${errMsg(err, "")}\n\nRecord it anyway?`)) { setBusy(false); return addRecovery(true); }
      } else {
        toast.error(errMsg(err, "Failed to record recovery"));
      }
    } finally {
      setBusy(false);
    }
  };

  const removeRecovery = async (rid: string) => {
    if (!r || !window.confirm("Remove this recovery entry?")) return;
    try {
      await lossesApi.removeRecovery(r._id, rid);
      toast.success("Recovery removed");
      load();
    } catch (err) { toast.error(errMsg(err, "Failed to remove recovery")); }
  };

  const writeOff = async () => {
    if (!r) return;
    setBusy(true);
    try {
      await lossesApi.writeOff(r._id, reason);
      toast.success("Written off");
      setShowWriteOff(false);
      setReason("");
      load();
    } catch (err) { toast.error(errMsg(err, "Failed to write off")); } finally { setBusy(false); }
  };

  const reverseWriteOff = async () => {
    if (!r || !window.confirm("Reverse the write-off? The amount becomes outstanding again.")) return;
    try {
      await lossesApi.reverseWriteOff(r._id);
      toast.success("Write-off reversed");
      load();
    } catch (err) { toast.error(errMsg(err, "Failed to reverse write-off")); }
  };

  const remove = async () => {
    if (!r || !window.confirm(`Delete ${r.lossId}? It will be hidden from all lists and totals.`)) return;
    try {
      await lossesApi.remove(r._id);
      toast.success("Loss record deleted");
      router.push("/admin/losses/register");
    } catch (err) { toast.error(errMsg(err, "Failed to delete")); }
  };

  if (loading && !r) {
    return <div className="flex items-center justify-center gap-3 py-24 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>;
  }
  if (!r) return <div className="p-6 text-[#9090A8]">Loss record not found.</div>;

  const cost = lossCost(r);
  const hasActual = r.actualCost !== undefined && r.actualCost !== null;
  const unconfirmed = needsMatchCheck(r);
  const waLink = unconfirmed ? null : whatsappReminderLink(r);
  const rejected = r.source === "challan_check" && r.companyLiability && !!r.userId;
  const when = (d?: string | null) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "—");
  const verifyMatch = async (correct: boolean) => {
    if (!window.confirm(correct
      ? `Confirm this challan belongs to ${r.userId?.name ?? "this customer"}? Reminders and payment links become available.`
      : "Mark as NOT this customer? It becomes company liability and they won't be asked to pay.")) return;
    try {
      await lossesApi.verifyMatch(r._id, correct);
      toast.success(correct ? "Customer confirmed" : "Moved to company liability");
      load();
    } catch (err) { toast.error(errMsg(err, "Failed to update")); }
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="flex items-start gap-3">
          <Link href="/admin/losses/register" className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">{r.lossId}</h1>
              <LossStatusBadge status={r.status} />
            </div>
            <p className="text-[#9090A8] text-sm">{typeLabel(r.type)} · {fmtDate(r.incidentDate)} · from {SOURCE_LABEL[r.source]}</p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {editable && (
            <Link href={`/admin/losses/${r._id}/edit`} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
              <Pencil size={12} /> Edit
            </Link>
          )}
          {superAdmin && (
            <button onClick={remove} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FECACA] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]">
              <Trash2 size={12} /> Delete
            </button>
          )}
        </div>
      </div>

      {/* Challan ↔ customer check */}
      {r.source === "challan_check" && r.match && (
        <div className={`rounded-2xl border p-4 space-y-3 ${unconfirmed ? "bg-[#FFFBEB] border-[#F59E0B]/50" : "bg-white border-[#E4E5EF]"}`}>
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <p className="font-bold text-[#0F0F1A] text-sm">
                {unconfirmed ? "Check the customer before asking for money" : rejected ? "Marked as not this customer" : `Customer confirmed${r.challan?.matchVerifiedBy ? ` by ${r.challan.matchVerifiedBy}` : ""}`}
              </p>
              <p className="text-xs text-[#4A4A6A] mt-0.5">This challan was matched to {r.userId?.name ?? "the customer"} only by its date and time.</p>
            </div>
            {editable && (
              <div className="flex gap-2">
                {(unconfirmed || rejected) && (
                  <button onClick={() => verifyMatch(true)} className="px-3 py-2 rounded-xl bg-[#065F46] text-white text-xs font-bold">Yes, correct customer</button>
                )}
                {!rejected && (
                  <button onClick={() => verifyMatch(false)} className="px-3 py-2 rounded-xl border border-[#FECACA] text-[#B91C1C] text-xs font-bold bg-white">Not this customer</button>
                )}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
            <div><p className={labelCls}>Challan time</p><p className="font-semibold text-[#0F0F1A]">{r.match.timeKnown ? when(r.match.challanTime) : `${fmtDate(r.match.challanTime)} (no time)`}</p></div>
            <div><p className={labelCls}>Booking #{r.match.bookingCode} from</p><p className="text-[#0F0F1A]">{when(r.match.from)}</p></div>
            <div><p className={labelCls}>{r.match.toIsActual ? "Actually returned" : "Scheduled end"}</p><p className="text-[#0F0F1A]">{when(r.match.to)}</p></div>
            {r.match.pickupRecordedAt && <div><p className={labelCls}>Pickup check recorded</p><p className="text-[#4A4A6A]">{when(r.match.pickupRecordedAt)}</p></div>}
            {r.match.returnRecordedAt && <div><p className={labelCls}>Return check recorded</p><p className="text-[#4A4A6A]">{when(r.match.returnRecordedAt)}</p></div>}
          </div>
          {r.match.warnings.length > 0 && (
            <ul className="text-xs text-[#92400E] list-disc pl-4 space-y-0.5">
              {r.match.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* Money summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: hasActual ? "Actual Cost" : "Estimated Cost", value: cost, color: "#0F0F1A" },
          { label: "Charged to Customer", value: r.customerCharged, color: "#4A4A6A" },
          { label: "Recovered", value: r.recoveredTotal, color: "#065F46" },
          { label: "Written Off", value: r.writeOff?.amount || 0, color: "#4A4A6A" },
          { label: "Outstanding", value: r.outstanding, color: r.outstanding > 0 ? "#E8540A" : "#9090A8" },
        ].map((t) => (
          <div key={t.label} className="bg-white rounded-2xl border border-[#E4E5EF] p-4">
            <p className="text-xl font-black font-syne leading-none" style={{ color: t.color }}>{rupees(t.value)}</p>
            <p className="text-[#9090A8] text-[10px] font-semibold uppercase tracking-wider mt-1">{t.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {/* Details */}
          <div className={card + " space-y-3"}>
            <h2 className="font-bold text-[#0F0F1A]">Details</h2>
            <p className="text-sm text-[#4A4A6A] whitespace-pre-line">{r.description || "No description."}</p>
            {r.challan?.challanNumber && (
              <div className="text-sm text-[#4A4A6A] bg-[#F8F9FC] rounded-xl p-3 grid grid-cols-2 gap-2">
                <span><b>Challan:</b> {r.challan.challanNumber}</span>
                <span><b>Date:</b> {fmtDate(r.challan.challanDate)}</span>
                {r.challan.offence && <span className="col-span-2"><b>Offence:</b> {r.challan.offence}</span>}
                {r.challan.location && <span><b>Place:</b> {r.challan.location}</span>}
                {r.challan.challanStatus && <span><b>Status:</b> {r.challan.challanStatus}</span>}
              </div>
            )}
            {r.dispute?.disputeId && (
              <div className="text-sm text-[#4A4A6A] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 grid grid-cols-2 gap-2">
                <span className="col-span-2 font-bold text-[#B91C1C]">Razorpay dispute · {r.dispute.status || "open"}{r.dispute.phase ? ` (${r.dispute.phase})` : ""}</span>
                <span><b>Dispute:</b> <span className="font-mono text-xs">{r.dispute.disputeId}</span></span>
                <span><b>Payment:</b> <span className="font-mono text-xs">{r.dispute.paymentId || "—"}</span></span>
                {r.dispute.reasonCode && <span className="col-span-2"><b>Reason:</b> {r.dispute.reasonCode}</span>}
                {r.dispute.respondBy && <span className="col-span-2"><b>Respond to Razorpay by:</b> {fmtDate(r.dispute.respondBy)}</span>}
                <span className="col-span-2 text-xs text-[#9090A8]">Handle the dispute in the Razorpay dashboard. A win is recorded here automatically.</span>
              </div>
            )}
            {!hasActual && cost === 0 && (
              <p className="text-xs text-[#B45309] bg-[#FEF3C7] rounded-lg px-3 py-2">No cost recorded yet — edit this record to add an estimate or link the repair bill.</p>
            )}
          </div>

          {/* Recoveries */}
          <div className={card + " space-y-3"}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-[#0F0F1A]">Recoveries</h2>
              {editable && !showRecovery && (
                <button onClick={() => setShowRecovery(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8540A] text-white text-xs font-bold hover:bg-[#d14a08]">
                  <Plus size={12} /> Add Recovery
                </button>
              )}
            </div>

            {showRecovery && (
              <div className="border border-[#E4E5EF] rounded-xl p-4 space-y-3 bg-[#F8F9FC]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Amount (₹) *</label>
                    <input type="number" min={1} value={rec.amount} onChange={(e) => setRec({ ...rec, amount: e.target.value })} className={inputCls}
                      placeholder={`Up to ${rupees(Math.max(0, cost - r.recoveredTotal))}`} />
                  </div>
                  <div>
                    <label className={labelCls}>Date</label>
                    <DatePicker value={rec.date} onChange={(v) => setRec({ ...rec, date: v || "" })} placeholder="Today" />
                  </div>
                  <div>
                    <label className={labelCls}>From</label>
                    <select value={rec.source} onChange={(e) => setRec({ ...rec, source: e.target.value })} className={inputCls}>
                      {RECOVERY_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Mode</label>
                    <select value={rec.mode} onChange={(e) => setRec({ ...rec, mode: e.target.value })} className={inputCls}>
                      {RECOVERY_MODES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Note</label>
                    <input value={rec.note} onChange={(e) => setRec({ ...rec, note: e.target.value })} className={inputCls} placeholder="UTR / receipt number, who collected…" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Proof (screenshot / receipt)</label>
                    <input type="file" accept="image/*,application/pdf" onChange={(e) => setRecFile(e.target.files?.[0] || null)} className="text-sm" />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowRecovery(false)} className="px-4 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] bg-white">Cancel</button>
                  <button onClick={() => addRecovery()} disabled={busy || !rec.amount}
                    className="px-4 py-2 rounded-xl bg-[#E8540A] text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5">
                    {busy && <Loader2 size={12} className="animate-spin" />} Save Recovery
                  </button>
                </div>
              </div>
            )}

            {r.recoveries.length === 0 ? (
              <p className="text-sm text-[#9090A8]">Nothing recovered yet.</p>
            ) : (
              <div className="divide-y divide-[#E4E5EF]">
                {r.recoveries.map((x) => (
                  <div key={x._id} className="flex items-center gap-3 py-2.5 text-sm">
                    <div className="flex-1 min-w-0">
                      <p className="text-[#0F0F1A] font-semibold">
                        {rupees(x.amount)} <span className="font-normal text-[#9090A8]">· {RECOVERY_SOURCES.find((s) => s.value === x.source)?.label ?? x.source} · {recoveryModeLabel(x.mode)}</span>
                      </p>
                      <p className="text-xs text-[#9090A8] truncate">
                        {fmtDate(x.date)}
                        {typeof x.recordedBy === "object" && x.recordedBy?.name ? ` · by ${x.recordedBy.name}` : ""}
                        {x.note ? ` · ${x.note}` : ""}
                      </p>
                    </div>
                    {x.auto && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F1F2F7] text-[#4A4A6A]">AUTO</span>}
                    {x.claimId && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46]">CLAIM</span>}
                    {x.screenshotUrl && (
                      <a href={mediaUrl(x.screenshotUrl)} target="_blank" rel="noopener noreferrer" className="text-[#1E40AF]" title="View proof"><FileText size={15} /></a>
                    )}
                    {superAdmin && !x.auto && !x.claimId && !x.paymentLinkId && (
                      <button onClick={() => removeRecovery(x._id)} className="text-[#9090A8] hover:text-[#B91C1C]" title="Remove"><X size={15} /></button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Write-off */}
          {superAdmin && (r.outstanding > 0 || (r.writeOff?.amount || 0) > 0) && (
            <div className={card + " space-y-3"}>
              <h2 className="font-bold text-[#0F0F1A]">Write-off</h2>
              {(r.writeOff?.amount || 0) > 0 && (
                <div className="flex items-start justify-between gap-3 text-sm bg-[#F8F9FC] rounded-xl p-3">
                  <div>
                    <p className="font-semibold text-[#0F0F1A]">{rupees(r.writeOff?.amount)} written off</p>
                    <p className="text-xs text-[#9090A8]">
                      {fmtDate(r.writeOff?.at)}{typeof r.writeOff?.by === "object" && r.writeOff.by?.name ? ` · by ${r.writeOff.by.name}` : ""} · {r.writeOff?.reason}
                    </p>
                  </div>
                  <button onClick={reverseWriteOff} className="flex items-center gap-1 text-xs font-semibold text-[#1E40AF] whitespace-nowrap">
                    <RotateCcw size={12} /> Reverse
                  </button>
                </div>
              )}
              {r.outstanding > 0 && (showWriteOff ? (
                <div className="space-y-2">
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className={inputCls}
                    placeholder={`Why ${rupees(r.outstanding)} can't be recovered (required)`} />
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setShowWriteOff(false)} className="px-4 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A]">Cancel</button>
                    <button onClick={writeOff} disabled={busy || reason.trim().length < 5}
                      className="px-4 py-2 rounded-xl bg-[#B91C1C] text-white text-xs font-bold disabled:opacity-50">Write off {rupees(r.outstanding)}</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setShowWriteOff(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FECACA] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]">
                  <Ban size={12} /> Write off {rupees(r.outstanding)}
                </button>
              ))}
            </div>
          )}

          {/* Insurance */}
          {["damage", "accident", "theft", "other"].includes(r.type) && (
            <InsuranceClaimCard lossId={r._id} onChanged={load} />
          )}

          {/* Photos */}
          {(r.mediaUrls?.length ?? 0) > 0 && (
            <div className={card + " space-y-3"}>
              <h2 className="font-bold text-[#0F0F1A]">Photos & Documents</h2>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {r.mediaUrls!.map((u) => (
                  <a key={u} href={mediaUrl(u)} target="_blank" rel="noopener noreferrer"
                    className="aspect-square rounded-xl overflow-hidden border border-[#E4E5EF] bg-[#F8F9FC] flex items-center justify-center">
                    {/\.pdf($|\?)/i.test(u) ? <FileText size={22} className="text-[#9090A8]" /> : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(u)} alt="" className="w-full h-full object-cover" />
                    )}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Side column */}
        <div className="space-y-5">
          <div className={card + " space-y-3 text-sm"}>
            <h2 className="font-bold text-[#0F0F1A]">Linked To</h2>
            <p className="flex items-center gap-2 text-[#4A4A6A]"><Car size={14} className="text-[#9090A8]" />
              {vehicleOf(r) ? <span>{vehicleOf(r)!.name} · {vehicleOf(r)!.registrationNo}{r.vehicleType === "tempo" ? " (Tempo)" : ""}</span> : "—"}
            </p>
            <p className="flex items-center gap-2 text-[#4A4A6A]"><CalendarDays size={14} className="text-[#9090A8]" />
              {bookingOf(r) ? <Link className="text-[#1E40AF] font-semibold" href={bookingHref(r)!}>#{bookingOf(r)!.bookingId}</Link> : "No booking"}
            </p>
            <div className="flex items-start gap-2 text-[#4A4A6A]"><User size={14} className="text-[#9090A8] mt-0.5" />
              {r.companyLiability ? <span>Company liability</span> : r.userId ? (
                <div>
                  <p className="font-semibold text-[#0F0F1A]">{r.userId.name}{r.userId.isBlocked && <span className="ml-1 text-[10px] text-[#B91C1C]">BLOCKED</span>}</p>
                  <p className="text-xs">{r.userId.mobile}</p>
                </div>
              ) : <span>No customer</span>}
            </div>
            {r.outstanding > 0 && !r.companyLiability && r.userId && (
              waLink && (remindersOn && editable ? (
                <button onClick={sendReminder} disabled={reminding}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold disabled:opacity-60">
                  {reminding ? <Loader2 size={14} className="animate-spin" /> : <WhatsAppIcon size={15} />} Send WhatsApp Reminder
                </button>
              ) : (
                <a href={waLink} target="_blank" rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold">
                  <WhatsAppIcon size={15} /> Remind on WhatsApp
                </a>
              ))
            )}
            {!r.companyLiability && r.userId && !unconfirmed && (
              <LossPaymentLinks lossId={r._id} canSend={r.outstanding > 0} onPaid={load} />
            )}
            {(r.reminders?.length ?? 0) > 0 && (
              <div className="pt-2 border-t border-[#E4E5EF] space-y-1">
                <p className="text-[10px] font-bold text-[#9090A8] uppercase tracking-wider">Reminders sent</p>
                {[...r.reminders!].reverse().slice(0, 5).map((m, i) => (
                  <p key={i} className="text-xs text-[#4A4A6A]">
                    {new Date(m.at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} · {m.auto ? "Scheduled" : "Manual"} · {rupees(m.amount)}
                    {m.success === false && <span className="text-[#B91C1C]"> · failed</span>}
                  </p>
                ))}
              </div>
            )}
          </div>

          {(r.maintenanceLogIds?.length ?? 0) > 0 && (
            <div className={card + " space-y-2 text-sm"}>
              <h2 className="font-bold text-[#0F0F1A] flex items-center gap-2"><Wrench size={14} /> Repair Bills</h2>
              {r.maintenanceLogIds!.map((m) => (
                <div key={m._id} className="flex justify-between text-[#4A4A6A]">
                  <span>{m.category} · {fmtDate(m.date)}</span><span className="font-semibold">{rupees(m.amount)}</span>
                </div>
              ))}
            </div>
          )}

          <div className={card + " space-y-3"}>
            <h2 className="font-bold text-[#0F0F1A]">History</h2>
            <ol className="space-y-3 border-l-2 border-[#E4E5EF] pl-4">
              {[...(r.history || [])].reverse().map((h, i) => (
                <li key={i} className="text-sm">
                  <p className="font-semibold text-[#0F0F1A]">{h.action}</p>
                  {h.details && <p className="text-xs text-[#4A4A6A]">{h.details}</p>}
                  <p className="text-[10px] text-[#9090A8]">{new Date(h.at).toLocaleString("en-IN")} · {h.byName || "System"}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
