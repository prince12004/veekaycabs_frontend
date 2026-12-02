"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, RefreshCw, HandCoins, Eye, MessageCircle, BellRing, Link as LinkIcon } from "lucide-react";
import PaymentLinkModal from "@/components/admin/PaymentLinkModal";
import { canAdd, canEdit } from "@/lib/adminPermissions";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import LossStatusBadge from "@/components/admin/LossStatusBadge";
import { LOSS_TYPES, LossRecord, typeLabel, rupees, fmtDate, daysSince, vehicleOf, bookingOf } from "@/lib/losses";

const waLink = (r: LossRecord) => {
  const phone = (r.userId?.mobile || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1");
  if (!phone) return null;
  const text = encodeURIComponent(
    `Hello ${r.userId?.name ?? ""}, an amount of ${rupees(r.outstanding)} is pending against your Veekay booking` +
    `${bookingOf(r) ? ` #${bookingOf(r)!.bookingId}` : ""} for ${typeLabel(r.type).toLowerCase()}` +
    `${r.challan?.challanNumber ? ` (challan ${r.challan.challanNumber})` : ""}. Please clear it at the earliest.`
  );
  return `https://wa.me/${phone}?text=${text}`;
};

// Money a known customer still owes, oldest first — the follow-up list.
// Age buckets from the dashboard's "Unrecovered Amounts by Age" (?age=…).
const AGE_BUCKETS: Record<string, [number, number]> = { "0-30": [0, 30], "31-60": [31, 60], "60+": [61, Infinity] };

export default function RecoveryQueuePage() {
  return (
    <Suspense fallback={null}>
      <RecoveryQueue />
    </Suspense>
  );
}

function RecoveryQueue() {
  const router = useRouter();
  const sp = useSearchParams();
  const age = AGE_BUCKETS[sp.get("age") || ""] ? (sp.get("age") as string) : "";
  const [allRows, setRows] = useState<LossRecord[]>([]);
  const rows = age
    ? allRows.filter((r) => { const d = daysSince(r.incidentDate); return d >= AGE_BUCKETS[age][0] && d <= AGE_BUCKETS[age][1]; })
    : allRows;
  const [total, setTotal] = useState(0);
  const [type, setType] = useState("");
  const [loading, setLoading] = useState(true);
  const [remindersOn, setRemindersOn] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const canLink = canAdd("paymentLinks") || canEdit("lossManagement");

  useEffect(() => {
    lossesApi.reminderConfig().then(({ data }) => setRemindersOn(!!data.data?.configured)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    lossesApi.recoveryQueue(type ? { type } : undefined)
      .then(({ data }) => { setRows(data.data || []); setTotal(data.total || 0); })
      .catch(() => toast.error("Failed to load recovery queue"))
      .finally(() => setLoading(false));
  }, [type]);
  useEffect(() => { load(); }, [load]);

  const remind = async (r: LossRecord) => {
    setSendingId(r._id);
    try {
      await lossesApi.remind(r._id);
      toast.success(`Reminder sent to ${r.userId?.name ?? "customer"}`);
      load();
    } catch (err) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to send reminder");
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Recovery Queue</h1>
          <p className="text-[#9090A8] text-sm">
            {rows.length} open item{rows.length === 1 ? "" : "s"} · {rupees(age ? rows.reduce((s, r) => s + (r.outstanding || 0), 0) : total)} owed by customers · oldest first
            {age && (
              <button onClick={() => router.replace("/admin/losses/recovery")} className="ml-2 px-2 py-0.5 rounded-lg bg-[#FFF3ED] text-[#E8540A] text-xs font-bold">
                {age} days ✕
              </button>
            )}
          </p>
          <p className="text-xs text-[#9090A8] mt-0.5">
            {remindersOn ? "Automatic WhatsApp reminders go out 3, 7 and 15 days after a loss is recorded." : "Automatic WhatsApp reminders are off until the reminder template is set up."}
          </p>
        </div>
        <div className="flex gap-2">
          <select value={type} onChange={(e) => setType(e.target.value)} className="px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
            <option value="">All types</option>
            {LOSS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {linkFor && <PaymentLinkModal lossRecordId={linkFor} onClose={() => { setLinkFor(null); load(); }} />}

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <HandCoins size={32} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">Nothing to recover</p>
            <p className="text-xs mt-1">Every customer-owed loss is either recovered or written off</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {["Customer", "Loss", "Vehicle / Booking", "Incident", "Days Open", "Outstanding", "Status", ""].map((h) => (
                    <th key={h} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const days = daysSince(r.incidentDate);
                  const wa = waLink(r);
                  return (
                    <tr key={r._id} onClick={() => router.push(`/admin/losses/${r._id}`)}
                      className={cn("border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors cursor-pointer", i % 2 === 1 ? "bg-[#F8F9FC]/50" : "")}>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0F0F1A] text-sm">{r.userId?.name ?? "—"}</p>
                        <p className="text-[#9090A8] text-xs">{r.userId?.mobile ?? ""}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm text-[#0F0F1A]">{typeLabel(r.type)}</p>
                        <p className="text-[10px] text-[#9090A8] font-mono">{r.lossId}{r.challan?.challanNumber ? ` · ${r.challan.challanNumber}` : ""}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm text-[#0F0F1A]">{vehicleOf(r)?.registrationNo ?? "—"}</p>
                        <p className="text-xs text-[#9090A8]">{bookingOf(r) ? `#${bookingOf(r)!.bookingId}` : "No booking"}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4A4A6A] whitespace-nowrap">{fmtDate(r.incidentDate)}</td>
                      <td className="px-4 py-3.5 text-sm font-semibold whitespace-nowrap" style={{ color: days > 60 ? "#B91C1C" : days > 30 ? "#B45309" : "#4A4A6A" }}>
                        {days}
                        {(r.reminders?.length ?? 0) > 0 && <span className="block text-[10px] font-normal text-[#9090A8]">reminded {r.reminders!.length}×</span>}
                      </td>
                      <td className="px-4 py-3.5 text-sm font-bold text-[#E8540A] whitespace-nowrap">{rupees(r.outstanding)}</td>
                      <td className="px-4 py-3.5"><LossStatusBadge status={r.status} /></td>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {remindersOn && canEdit("lossManagement") && (
                            <button onClick={() => remind(r)} disabled={sendingId === r._id} title="Send WhatsApp reminder now"
                              className="w-8 h-8 rounded-lg bg-[#DCFCE7] text-[#15803D] hover:bg-[#15803D] hover:text-white transition-colors flex items-center justify-center disabled:opacity-50">
                              {sendingId === r._id ? <Loader2 size={13} className="animate-spin" /> : <BellRing size={13} />}
                            </button>
                          )}
                          {canLink && (
                            <button onClick={() => setLinkFor(r._id)} title="Send a Razorpay payment link"
                              className="w-8 h-8 rounded-lg bg-[#E0E7FF] text-[#3730A3] hover:bg-[#3730A3] hover:text-white transition-colors flex items-center justify-center">
                              <LinkIcon size={13} />
                            </button>
                          )}
                          {!remindersOn && wa && (
                            <a href={wa} target="_blank" rel="noopener noreferrer" title="Remind on WhatsApp"
                              className="w-8 h-8 rounded-lg bg-[#DCFCE7] text-[#15803D] hover:bg-[#15803D] hover:text-white transition-colors flex items-center justify-center">
                              <MessageCircle size={13} />
                            </a>
                          )}
                          <Link href={`/admin/losses/${r._id}`} title="Open — record a payment here"
                            className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition-colors flex items-center justify-center">
                            <Eye size={13} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
