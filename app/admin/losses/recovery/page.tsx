"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, RefreshCw, HandCoins, Eye, Link as LinkIcon, Search, ChevronLeft, ChevronRight, X } from "lucide-react";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import PaymentLinkModal from "@/components/admin/PaymentLinkModal";
import { canAdd, canEdit } from "@/lib/adminPermissions";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import LossStatusBadge from "@/components/admin/LossStatusBadge";
import { LOSS_TYPES, LossRecord, rupees, fmtDate, daysSince, vehicleOf, bookingOf, typeLabel, whatsappReminderLink, needsMatchCheck } from "@/lib/losses";

// Money a known customer still owes, oldest first — the follow-up list.
// Age buckets from the dashboard's "Unrecovered Amounts by Age" (?age=…).
const AGES = ["0-30", "31-60", "60+"];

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
  const age = AGES.includes(sp.get("age") || "") ? (sp.get("age") as string) : "";
  const [rows, setRows] = useState<LossRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [count, setCount] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [verify, setVerify] = useState("");
  const [unverified, setUnverified] = useState(0);
  const latestRequest = useRef(0);
  const [loading, setLoading] = useState(true);
  const [remindersOn, setRemindersOn] = useState(false);
  const [scheduleDays, setScheduleDays] = useState<number[]>([3, 7, 15]);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const canLink = canAdd("paymentLinks") || canEdit("lossManagement");

  useEffect(() => {
    lossesApi.reminderConfig()
      .then(({ data }) => { setRemindersOn(!!data.data?.configured); if (data.data?.scheduleDays?.length) setScheduleDays(data.data.scheduleDays); })
      .catch(() => {});
  }, []);

  // Search as you type, after a short pause.
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setPage(1); }, [age]);

  const load = useCallback(() => {
    const request = ++latestRequest.current;
    setLoading(true);
    const params: Record<string, string> = { page: String(page), limit: String(pageSize) };
    if (type) params.type = type;
    if (age) params.age = age;
    if (query) params.search = query;
    if (verify) params.verify = verify;
    lossesApi.recoveryQueue(params)
      .then(({ data }) => {
        if (request !== latestRequest.current) return; // a newer search has since been sent
        setRows(data.data || []);
        setTotal(data.total || 0);
        setCount(data.count || 0);
        setUnverified(data.unverified || 0);
        setPages(data.pages || 1);
        if (page > (data.pages || 1)) setPage(data.pages || 1); // e.g. the last item on the last page was paid
      })
      .catch(() => { if (request === latestRequest.current) toast.error("Failed to load recovery queue"); })
      .finally(() => { if (request === latestRequest.current) setLoading(false); });
  }, [page, pageSize, type, age, query, verify]);
  useEffect(() => { load(); }, [load]);

  // Sends the approved reminder template straight from the server. If that
  // fails, offers to open WhatsApp with the same message instead.
  const remind = async (r: LossRecord) => {
    if (!window.confirm(`Send the payment reminder on WhatsApp to ${r.userId?.name ?? "this customer"} (${rupees(r.outstanding)})?`)) return;
    setSendingId(r._id);
    try {
      await lossesApi.remind(r._id);
      toast.success(`Reminder sent to ${r.userId?.name ?? "customer"}`);
      load();
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to send reminder";
      const link = whatsappReminderLink(r);
      if (link && window.confirm(`${msg}\n\nOpen WhatsApp with the message instead?`)) window.open(link, "_blank", "noopener,noreferrer");
      else toast.error(msg);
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
            {count} {query || type || age ? "matching" : "open"} item{count === 1 ? "" : "s"} · {rupees(total)} owed by customers · oldest first
            {age && (
              <button onClick={() => router.replace("/admin/losses/recovery")} className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF3ED] text-[#E8540A] text-xs font-bold">
                {age} days <X size={12} />
              </button>
            )}
          </p>
          <p className="text-xs text-[#9090A8] mt-0.5">
            {remindersOn ? `Automatic WhatsApp reminders go out ${scheduleDays.slice(0, -1).join(", ")}${scheduleDays.length > 1 ? " and " : ""}${scheduleDays[scheduleDays.length - 1]} days after a loss is recorded.` : "Automatic WhatsApp reminders are off until the reminder template is set up."}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <select value={verify} onChange={(e) => { setVerify(e.target.value); setPage(1); }} className="px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
            <option value="">All items</option>
            <option value="pending">Customer to be checked{unverified ? ` (${unverified})` : ""}</option>
            <option value="ready">Ready to collect</option>
          </select>
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className="px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
            <option value="">All types</option>
            {LOSS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-4">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer name, mobile, vehicle number, booking ID, loss ID, challan number..."
            className="w-full pl-9 pr-9 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
          {search && (
            <button onClick={() => setSearch("")} title="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9090A8] hover:text-[#4A4A6A]">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {linkFor && <PaymentLinkModal lossRecordId={linkFor} onClose={() => { setLinkFor(null); load(); }} />}

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <HandCoins size={32} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">{query || type || age ? "No matching items" : "Nothing to recover"}</p>
            <p className="text-xs mt-1">{query || type || age ? "Try a different search or filter" : "Every customer-owed loss is either recovered or written off"}</p>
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
                  const unconfirmed = needsMatchCheck(r);
                  const wa = unconfirmed ? null : whatsappReminderLink(r);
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
                      <td className="px-4 py-3.5">
                        <LossStatusBadge status={r.status} />
                        {unconfirmed && <span className="block mt-1 text-[10px] font-bold text-[#B45309] whitespace-nowrap">Check customer</span>}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {canLink && !unconfirmed && (
                            <button onClick={() => setLinkFor(r._id)} title="Send a Razorpay payment link"
                              className="w-8 h-8 rounded-lg bg-[#E0E7FF] text-[#3730A3] hover:bg-[#3730A3] hover:text-white transition-colors flex items-center justify-center">
                              <LinkIcon size={13} />
                            </button>
                          )}
                          {wa && (remindersOn && canEdit("lossManagement") ? (
                            <button onClick={() => remind(r)} disabled={sendingId === r._id} title="Send WhatsApp reminder"
                              className="w-8 h-8 rounded-lg bg-[#E7F9EE] text-[#25D366] hover:bg-[#25D366] hover:text-white transition-colors flex items-center justify-center disabled:opacity-50">
                              {sendingId === r._id ? <Loader2 size={14} className="animate-spin" /> : <WhatsAppIcon size={16} />}
                            </button>
                          ) : (
                            <a href={wa} target="_blank" rel="noopener noreferrer" title="Send reminder on WhatsApp"
                              className="w-8 h-8 rounded-lg bg-[#E7F9EE] text-[#25D366] hover:bg-[#25D366] hover:text-white transition-colors flex items-center justify-center">
                              <WhatsAppIcon size={16} />
                            </a>
                          ))}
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

        {!loading && rows.length > 0 && (
          <div className="flex items-center justify-between flex-wrap gap-3 px-6 py-4 border-t border-[#E4E5EF]">
            <p className="text-[#9090A8] text-sm">
              Showing {(page - 1) * pageSize + 1}–{(page - 1) * pageSize + rows.length} of {count} · Page {page} of {pages}
            </p>
            <div className="flex items-center gap-2">
              <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                className="px-2 py-2 border border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
                {[20, 50, 100].map((n) => <option key={n} value={n}>{n} per page</option>)}
              </select>
              <button onClick={() => setPage(page - 1)} disabled={page <= 1} title="Previous page"
                className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] disabled:opacity-40">
                <ChevronLeft size={16} />
              </button>
              <span className="w-9 h-9 rounded-xl bg-[#E8540A] text-white font-bold text-sm flex items-center justify-center">{page}</span>
              <button onClick={() => setPage(page + 1)} disabled={page >= pages} title="Next page"
                className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] disabled:opacity-40">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
