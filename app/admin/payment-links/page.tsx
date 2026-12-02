"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Copy, CheckCircle, Search, Loader2, RefreshCw, Link as LinkIcon, Ban, MessageCircle } from "lucide-react";
import toast from "react-hot-toast";
import { paymentLinksApi } from "@/lib/api";
import { canAdd } from "@/lib/adminPermissions";
import { cn } from "@/lib/utils";
import PaymentLinkModal from "@/components/admin/PaymentLinkModal";
import { LINK_STATUS_META, PaymentLinkRow, PaymentLinkStatus, rupees, fmtDate } from "@/lib/losses";

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function PaymentLinksPage() {
  const [rows, setRows] = useState<PaymentLinkRow[]>([]);
  const [totals, setTotals] = useState({ pendingAmount: 0, pendingCount: 0, collected: 0, expiredCount: 0 });
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const canCreate = canAdd("paymentLinks");

  const load = useCallback(() => {
    setLoading(true);
    const p: Record<string, string> = {};
    if (search.trim()) p.search = search.trim();
    if (status) p.status = status;
    paymentLinksApi.list(p)
      .then(({ data }) => { setRows(data.data || []); setTotals(data.totals); setConfigured(data.configured !== false); })
      .catch(() => toast.error("Failed to load payment links"))
      .finally(() => setLoading(false));
  }, [search, status]);

  useEffect(() => { load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(load, 400);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = (r: PaymentLinkRow) => {
    if (!r.link) return;
    navigator.clipboard.writeText(r.link).then(() => { setCopied(r._id); setTimeout(() => setCopied(null), 2000); });
  };

  const refresh = async (r: PaymentLinkRow) => {
    setBusyId(r._id);
    try {
      const { data } = await paymentLinksApi.refresh(r._id);
      toast.success(data.data?.status === "paid" ? "Paid — recorded" : `Still ${LINK_STATUS_META[data.data?.status as PaymentLinkStatus]?.label.toLowerCase() ?? "pending"}`);
      load();
    } catch (err) { toast.error(errMsg(err, "Could not check with Razorpay")); } finally { setBusyId(null); }
  };

  const cancel = async (r: PaymentLinkRow) => {
    if (!window.confirm(`Cancel the ${rupees(r.amount)} link for ${r.customerName || r.customerMobile}? The customer won't be able to pay it.`)) return;
    setBusyId(r._id);
    try {
      await paymentLinksApi.cancel(r._id);
      toast.success("Link cancelled");
      load();
    } catch (err) { toast.error(errMsg(err, "Failed to cancel")); } finally { setBusyId(null); }
  };

  const waHref = (r: PaymentLinkRow) => r.link && r.customerMobile
    ? `https://wa.me/${r.customerMobile.replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${r.customerName || ""}, please pay ${rupees(r.amount)} to Veekay Cabs for ${r.purpose.replace(/^Payment for /, "")}: ${r.link}`)}`
    : null;

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Payment Links</h1>
          <p className="text-[#9090A8] text-sm">Razorpay links for balances, damage and challans — payments are recorded automatically</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
          {canCreate && (
            <button onClick={() => setShowCreate(true)} disabled={!configured}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8540A] text-white text-xs font-bold hover:bg-[#d14a08] disabled:opacity-50">
              <Plus size={12} /> Create Link
            </button>
          )}
        </div>
      </div>

      {!configured && (
        <p className="text-sm text-[#92400E] bg-[#FEF3C7] rounded-xl px-4 py-3">Razorpay keys aren&apos;t set on the server, so links can&apos;t be created yet.</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: `Pending · ${totals.pendingCount} link${totals.pendingCount === 1 ? "" : "s"}`, value: rupees(totals.pendingAmount), color: "#B45309", filter: "created" },
          { label: "Collected", value: rupees(totals.collected), color: "#065F46", filter: "paid" },
          { label: "Expired / Cancelled", value: String(totals.expiredCount), color: "#991B1B", filter: "expired,cancelled" },
        ].map((t) => {
          const active = status === t.filter;
          return (
            <button key={t.label} type="button" onClick={() => setStatus(active ? "" : t.filter)}
              className={cn("text-left bg-white rounded-2xl border p-4 transition-all", active ? "ring-2" : "border-[#E4E5EF] hover:border-[#9090A8]")}
              style={active ? { borderColor: t.color, ["--tw-ring-color" as string]: `${t.color}26` } : undefined}>
              <p className="text-2xl font-black font-syne leading-none" style={{ color: t.color }}>{t.value}</p>
              <p className="text-[#9090A8] text-[10px] font-semibold uppercase tracking-wider mt-1">{t.label}</p>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-56">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, mobile, booking ID, purpose..."
            className="w-full pl-9 pr-4 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm bg-white">
          <option value="">All statuses</option>
          {(Object.keys(LINK_STATUS_META) as PaymentLinkStatus[]).map((s) => <option key={s} value={s}>{LINK_STATUS_META[s].label}</option>)}
          <option value="expired,cancelled">Expired or cancelled</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <LinkIcon size={32} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">No payment links yet</p>
            <p className="text-xs mt-1">Create one here, or from a loss record or the Recovery Queue</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {["Customer", "For", "Amount", "Created", "Expires / Paid", "Status", ""].map((h) => (
                    <th key={h} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const meta = LINK_STATUS_META[r.status];
                  const ref = r.lossRecordId
                    ? { href: `/admin/losses/${r.lossRecordId._id}`, text: r.lossRecordId.lossId }
                    : r.bookingId ? { href: `/admin/bookings/${r.bookingId._id}`, text: `#${r.bookingId.bookingId}` }
                    : r.tempoBookingId ? { href: `/admin/tempo-admin/bookings/${r.tempoBookingId._id}`, text: `#${r.tempoBookingId.bookingId}` }
                    : null;
                  const wa = r.status === "created" ? waHref(r) : null;
                  return (
                    <tr key={r._id} className={cn("border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors", i % 2 === 1 ? "bg-[#F8F9FC]/50" : "")}>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0F0F1A] text-sm">{r.customerName || "—"}</p>
                        <p className="text-[#9090A8] text-xs">{r.customerMobile}</p>
                      </td>
                      <td className="px-4 py-3.5 max-w-[260px]">
                        <p className="text-sm text-[#0F0F1A] truncate" title={r.purpose}>{r.purpose}</p>
                        {ref && <Link href={ref.href} className="text-[10px] font-mono text-[#1E40AF]">{ref.text}</Link>}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-[#0F0F1A] text-sm whitespace-nowrap">{rupees(r.amount)}</td>
                      <td className="px-4 py-3.5 text-xs text-[#4A4A6A] whitespace-nowrap">
                        {fmtDate(r.createdAt)}{r.createdBy?.name && <span className="block text-[10px] text-[#9090A8]">by {r.createdBy.name}</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4A4A6A] whitespace-nowrap">{r.status === "paid" ? fmtDate(r.paidAt) : fmtDate(r.expiresAt)}</td>
                      <td className="px-4 py-3.5">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-1.5">
                          {r.link && r.status === "created" && (
                            <button onClick={() => copy(r)} title="Copy link" className="w-8 h-8 rounded-lg bg-[#F1F2F7] text-[#4A4A6A] hover:bg-[#4A4A6A] hover:text-white flex items-center justify-center">
                              {copied === r._id ? <CheckCircle size={13} /> : <Copy size={13} />}
                            </button>
                          )}
                          {wa && (
                            <a href={wa} target="_blank" rel="noopener noreferrer" title="Share on WhatsApp" className="w-8 h-8 rounded-lg bg-[#DCFCE7] text-[#15803D] hover:bg-[#15803D] hover:text-white flex items-center justify-center">
                              <MessageCircle size={13} />
                            </a>
                          )}
                          {r.status === "created" && (
                            <button onClick={() => refresh(r)} disabled={busyId === r._id} title="Check payment status with Razorpay"
                              className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white flex items-center justify-center disabled:opacity-50">
                              {busyId === r._id ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                            </button>
                          )}
                          {r.status === "created" && canCreate && (
                            <button onClick={() => cancel(r)} disabled={busyId === r._id} title="Cancel link"
                              className="w-8 h-8 rounded-lg bg-[#FEE2E2] text-[#991B1B] hover:bg-[#EF4444] hover:text-white flex items-center justify-center disabled:opacity-50">
                              <Ban size={13} />
                            </button>
                          )}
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

      {showCreate && <PaymentLinkModal onClose={() => setShowCreate(false)} onCreated={() => load()} />}
    </div>
  );
}
