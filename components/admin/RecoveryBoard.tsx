"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, RefreshCw, HandCoins, Eye, Link as LinkIcon, Search, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, X, Ban, Undo2 } from "lucide-react";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import ReminderModal from "@/components/admin/ReminderModal";
import CustomerReminderModal from "@/components/admin/CustomerReminderModal";
import PaymentLinkModal from "@/components/admin/PaymentLinkModal";
import RecoveryTiles, { RecoveryView } from "@/components/admin/RecoveryTiles";
import BookedByFilter from "@/components/admin/BookedByFilter";
import { canAdd, canEdit, isSuperAdmin } from "@/lib/adminPermissions";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import LossStatusBadge from "@/components/admin/LossStatusBadge";
import { LOSS_TYPES, LossRecord, rupees, fmtDate, daysSince, vehicleOf, bookingOf, typeLabel, whatsappReminderLink, whatsappBookedByLink, needsMatchCheck } from "@/lib/losses";

// Customers and what they owe (pending), have paid back (collected) or that
// was given up on (lost). One row per customer; "View" opens their items.
// Age buckets from the dashboard's "Unrecovered Amounts by Age" (?age=…).
const AGES = ["0-30", "31-60", "60+"];

interface CustomerRow {
  _id: string;
  customer: LossRecord["userId"] | null;
  total: number;
  oldest: string;
  last: string | null;
  items: LossRecord[];
}

const daysColor = (days: number) => (days > 60 ? "#B91C1C" : days > 30 ? "#B45309" : "#4A4A6A");
const remindedCount = (r: LossRecord) => r.reminders?.filter((m) => m.to !== "booked_by").length ?? 0;
const unique = (values: (string | undefined)[]) => Array.from(new Set(values.filter(Boolean))) as string[];
// Team members the customer's bookings were made under ("Booked By").
const bookedByOf = (items: LossRecord[]) => unique(items.map((r) => r.bookedBy?.name?.trim()));
// "Challan / Fine × 3, Damage"
const typeSummary = (items: LossRecord[]) =>
  unique(items.map((r) => r.type)).map((t) => {
    const n = items.filter((r) => r.type === t).length;
    return `${typeLabel(t)}${n > 1 ? ` × ${n}` : ""}`;
  }).join(", ");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const reasonOf = (items: LossRecord[]) => items.find((r) => r.writeOff?.reason)?.writeOff?.reason ?? "";
const writerOf = (r: LossRecord) => (typeof r.writeOff?.by === "object" ? r.writeOff.by?.name : "") || "";

const COPY: Record<Exclude<RecoveryView, "bookings">, { title: string; amountHead: string; dateHead: string; empty: string; emptyHint: string }> = {
  pending: { title: "Recovery Queue", amountHead: "Total Outstanding", dateHead: "Oldest Incident", empty: "Nothing to recover", emptyHint: "Every customer-owed loss is either recovered or written off" },
  collected: { title: "Recovery Queue", amountHead: "Total Collected", dateHead: "Last Payment", empty: "Nothing collected yet", emptyHint: "Items appear here once the customer has paid them in full" },
  lost: { title: "Lost / Written-Off", amountHead: "Written Off", dateHead: "Written Off On", empty: "No lost accounts", emptyHint: "Customers you mark as lost in the Recovery Queue show up here" },
};

export default function RecoveryBoard({ view }: { view: Exclude<RecoveryView, "bookings"> }) {
  const router = useRouter();
  const sp = useSearchParams();
  const copy = COPY[view];
  const age = AGES.includes(sp.get("age") || "") ? (sp.get("age") as string) : "";
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [itemCount, setItemCount] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [count, setCount] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [verify, setVerify] = useState("");
  const [bookedBy, setBookedBy] = useState("");
  const [unverified, setUnverified] = useState(0);
  const latestRequest = useRef(0);
  const [loading, setLoading] = useState(true);
  const [remindersOn, setRemindersOn] = useState(false);
  const [scheduleDays, setScheduleDays] = useState<number[]>([3, 7, 15]);
  const [reminderFor, setReminderFor] = useState<LossRecord | null>(null);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [remindAll, setRemindAll] = useState<string | null>(null);
  const [superAdmin, setSuperAdmin] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<"writeoff" | "restore" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [tilesKey, setTilesKey] = useState(0);
  const canLink = canAdd("paymentLinks") || canEdit("lossManagement");
  const pending = view === "pending";
  const canSelect = superAdmin && (pending || view === "lost");

  useEffect(() => { setSuperAdmin(isSuperAdmin()); }, []);
  useEffect(() => {
    if (!pending) return;
    lossesApi.reminderConfig()
      .then(({ data }) => { setRemindersOn(!!data.data?.autoEnabled); if (data.data?.scheduleDays?.length) setScheduleDays(data.data.scheduleDays); })
      .catch(() => {});
  }, [pending]);

  // Search as you type, after a short pause.
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setPage(1); }, [age]);

  const load = useCallback(() => {
    const request = ++latestRequest.current;
    setLoading(true);
    const params: Record<string, string> = { page: String(page), limit: String(pageSize), view };
    if (type) params.type = type;
    if (age) params.age = age;
    if (query) params.search = query;
    if (bookedBy) params.bookedBy = bookedBy;
    if (verify && pending) params.verify = verify;
    lossesApi.recoveryQueue(params)
      .then(({ data }) => {
        if (request !== latestRequest.current) return; // a newer search has since been sent
        setRows(data.data || []);
        setTotal(data.total || 0);
        setCount(data.count || 0);
        setItemCount(data.itemCount || 0);
        setUnverified(data.unverified || 0);
        setPages(data.pages || 1);
        setSelected(new Set()); // a selection only makes sense for the rows it was made on
        if (page > (data.pages || 1)) setPage(data.pages || 1); // e.g. the last item on the last page was paid
      })
      .catch(() => { if (request === latestRequest.current) toast.error("Failed to load the list"); })
      .finally(() => { if (request === latestRequest.current) setLoading(false); });
  }, [page, pageSize, type, age, query, bookedBy, verify, view, pending]);
  useEffect(() => { load(); }, [load]);

  const writable = (c: CustomerRow) => !pending || (c.items ?? []).some((r) => !needsMatchCheck(r));
  const selectable = rows.filter(writable);
  const picked = rows.filter((c) => selected.has(c._id));
  const pickedTotal = picked.reduce((s, c) => s + c.total, 0);
  const pickedToCheck = picked.reduce((s, c) => s + (c.items ?? []).filter(needsMatchCheck).length, 0);
  const allPicked = selectable.length > 0 && selectable.every((c) => selected.has(c._id));
  const toggle = (id: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSelected(allPicked ? new Set() : new Set(selectable.map((c) => c._id)));
  const reloadAll = () => { load(); setTilesKey((k) => k + 1); };

  const confirm = async () => {
    setBusy(true);
    try {
      const ids = picked.map((c) => c._id);
      if (dialog === "writeoff") {
        const { data } = await lossesApi.bulkWriteOff(ids, reason.trim());
        const d = data.data;
        toast.success(`${plural(d.customers, "customer")} marked lost · ${rupees(d.amount)} removed from Pending Collection`);
        if (d.skippedUnverified) toast(`${plural(d.skippedUnverified, "challan")} skipped — customer not checked yet`, { icon: "⚠️" });
        if (d.failed) toast.error(`${plural(d.failed, "item")} could not be updated`);
      } else {
        const { data } = await lossesApi.bulkRestore(ids);
        const d = data.data;
        toast.success(`${plural(d.customers, "customer")} moved back · ${rupees(d.amount)} is pending again`);
        if (d.failed) toast.error(`${plural(d.failed, "item")} could not be updated`);
      }
      setDialog(null);
      setReason("");
      reloadAll();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const filtered = !!(query || type || age || bookedBy);
  const colSpan = 8 + (canSelect ? 1 : 0);
  const heads = pending
    ? ["Customer", "Losses", "Vehicle / Booking", "Booked By", copy.dateHead, "Days Open", copy.amountHead, ""]
    : view === "collected"
      ? ["Customer", "Losses", "Vehicle / Booking", "Booked By", copy.dateHead, "", copy.amountHead, ""]
      : ["Customer", "Losses", "Vehicle / Booking", "Booked By", copy.dateHead, "Reason", copy.amountHead, ""];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">{copy.title}</h1>
          <p className="text-[#9090A8] text-sm">
            {count} customer{count === 1 ? "" : "s"} · {itemCount} {filtered ? "matching" : pending ? "open" : ""} item{itemCount === 1 ? "" : "s"} ·{" "}
            {rupees(total)} {pending ? "owed · oldest first" : view === "collected" ? "collected · latest first" : "written off · latest first"}
            {age && (
              <button onClick={() => router.replace("/admin/losses/recovery")} className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF3ED] text-[#E8540A] text-xs font-bold">
                {age} days <X size={12} />
              </button>
            )}
          </p>
          {pending && (
            <p className="text-xs text-[#9090A8] mt-0.5">
              {remindersOn ? `Automatic WhatsApp reminders go out ${scheduleDays.slice(0, -1).join(", ")}${scheduleDays.length > 1 ? " and " : ""}${scheduleDays[scheduleDays.length - 1]} days after a loss is recorded.` : "Automatic WhatsApp reminders are off. Press View on a customer, then use the WhatsApp icon to send one."}
            </p>
          )}
          {view === "lost" && <p className="text-xs text-[#9090A8] mt-0.5">These amounts are no longer chased or counted in Pending Collection. They still count as a loss in the Loss Register.</p>}
        </div>
        <div className="flex gap-2 flex-wrap">
          {pending && (
            <select value={verify} onChange={(e) => { setVerify(e.target.value); setPage(1); }} className="px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
              <option value="">All items</option>
              <option value="pending">Customer to be checked{unverified ? ` (${unverified})` : ""}</option>
              <option value="ready">Ready to collect</option>
            </select>
          )}
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className="px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
            <option value="">All types</option>
            {LOSS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button onClick={reloadAll} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      <RecoveryTiles active={view} refreshKey={tilesKey} />

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, mobile, vehicle, booking ID, booked by, loss ID, challan number..."
            className="w-full pl-9 pr-9 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
          {search && (
            <button onClick={() => setSearch("")} title="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9090A8] hover:text-[#4A4A6A]">
              <X size={14} />
            </button>
          )}
        </div>
        <BookedByFilter value={bookedBy} onChange={(v) => { setBookedBy(v); setPage(1); }} />
      </div>

      {canSelect && selected.size > 0 && (
        <div className="sticky top-2 z-20 flex items-center justify-between flex-wrap gap-3 bg-[#0F0F1A] text-white rounded-2xl px-4 py-3 shadow-lg">
          <p className="text-sm">
            <span className="font-bold">{plural(selected.size, "customer")} selected</span> · {rupees(pickedTotal)}
          </p>
          <div className="flex gap-2">
            <button onClick={() => setSelected(new Set())} className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20">Clear</button>
            {pending ? (
              <button onClick={() => setDialog("writeoff")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B]">
                <Ban size={13} /> Mark as Lost / Written-Off
              </button>
            ) : (
              <button onClick={() => setDialog("restore")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#E8540A] hover:bg-[#C94608]">
                <Undo2 size={13} /> Move back to Recovery Queue
              </button>
            )}
          </div>
        </div>
      )}

      {pending && reminderFor && <ReminderModal record={reminderFor} onClose={() => setReminderFor(null)} onSent={load} />}
      {pending && remindAll && <CustomerReminderModal userId={remindAll} onClose={() => setRemindAll(null)} onSent={load} />}
      {pending && linkFor && <PaymentLinkModal lossRecordId={linkFor} onClose={() => { setLinkFor(null); load(); }} />}

      {dialog && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => !busy && setDialog(null)}>
          <div role="dialog" aria-modal="true" className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            {dialog === "writeoff" ? (
              <>
                <h2 className="text-lg font-black text-[#0F0F1A]">Mark as Lost / Written-Off</h2>
                <p className="text-sm text-[#4A4A6A]">
                  <b>{plural(selected.size, "customer")}</b> · <b>{rupees(pickedTotal)}</b> will leave Pending Collection and move to Lost / Written-Off. Their chase stops, and no more reminders go out.
                </p>
                {pickedToCheck > 0 && <p className="text-xs text-[#B45309]">{plural(pickedToCheck, "challan")} still need the customer checked and will be skipped.</p>}
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why is this not recoverable? (required, min 5 characters)"
                  className="w-full px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
                <p className="text-[11px] text-[#9090A8]">Nothing is deleted. You can move a customer back from the Lost / Written-Off page.</p>
              </>
            ) : (
              <>
                <h2 className="text-lg font-black text-[#0F0F1A]">Move back to Recovery Queue</h2>
                <p className="text-sm text-[#4A4A6A]"><b>{plural(selected.size, "customer")}</b> · <b>{rupees(pickedTotal)}</b> will count as Pending Collection again.</p>
              </>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setDialog(null)} disabled={busy} className="px-4 py-2 rounded-xl text-sm font-semibold border border-[#E4E5EF] text-[#4A4A6A]">Cancel</button>
              <button onClick={confirm} disabled={busy || (dialog === "writeoff" && reason.trim().length < 5)}
                className={cn("inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50", dialog === "writeoff" ? "bg-[#B91C1C]" : "bg-[#E8540A]")}>
                {busy && <Loader2 size={14} className="animate-spin" />} {dialog === "writeoff" ? "Mark as lost" : "Move back"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <HandCoins size={32} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">{filtered ? "No matching items" : copy.empty}</p>
            <p className="text-xs mt-1">{filtered ? "Try a different search or filter" : copy.emptyHint}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {canSelect && (
                    <th className="pl-4 py-3.5 w-8">
                      <input type="checkbox" checked={allPicked} onChange={toggleAll} aria-label="Select all customers on this page" className="w-4 h-4 accent-[#E8540A]" />
                    </th>
                  )}
                  {heads.map((h, i) => (
                    <th key={`${h}-${i}`} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const items = c.items ?? [];
                  const open = openId === c._id;
                  const days = daysSince(c.oldest);
                  const toCheck = pending ? items.filter(needsMatchCheck).length : 0;
                  const vehicles = unique(items.map((r) => vehicleOf(r)?.registrationNo));
                  const bookings = unique(items.map((r) => bookingOf(r)?.bookingId));
                  const staff = bookedByOf(items);
                  const why = reasonOf(items);
                  return (
                    <Fragment key={c._id}>
                      <tr onClick={() => setOpenId(open ? null : c._id)}
                        className={cn("border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors cursor-pointer", open && "bg-[#FFF3ED]")}>
                        {canSelect && (
                          <td className="pl-4 py-3.5 w-8" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={selected.has(c._id)} onChange={() => toggle(c._id)} disabled={!writable(c)}
                              title={writable(c) ? undefined : "Check the customer on these challans first"}
                              aria-label={`Select ${c.customer?.name ?? "customer"}`} className="w-4 h-4 accent-[#E8540A] disabled:opacity-30" />
                          </td>
                        )}
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#0F0F1A] text-sm">{c.customer?.name ?? "—"}</p>
                          <p className="text-[#9090A8] text-xs">{c.customer?.mobile ?? ""}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-sm text-[#0F0F1A]">{items.length} item{items.length === 1 ? "" : "s"}</p>
                          <p className="text-[11px] text-[#9090A8]">{typeSummary(items)}</p>
                          {toCheck > 0 && <p className="text-[10px] font-bold text-[#B45309]">{toCheck} to check</p>}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-sm text-[#0F0F1A]">{vehicles[0] ?? "—"}{vehicles.length > 1 ? ` +${vehicles.length - 1}` : ""}</p>
                          <p className="text-xs text-[#9090A8]">{bookings[0] ? `#${bookings[0]}${bookings.length > 1 ? ` +${bookings.length - 1}` : ""}` : "No booking"}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-sm text-[#0F0F1A] whitespace-nowrap">{staff[0] ?? "—"}{staff.length > 1 ? ` +${staff.length - 1}` : ""}</p>
                          {staff.length > 1 && <p className="text-[11px] text-[#9090A8]" title={staff.join(", ")}>{staff.slice(1).join(", ")}</p>}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#4A4A6A] whitespace-nowrap">{fmtDate(pending ? c.oldest : (c.last ?? ""))}</td>
                        {pending ? (
                          <td className="px-4 py-3.5 text-sm font-semibold" style={{ color: daysColor(days) }}>{days}</td>
                        ) : view === "lost" ? (
                          <td className="px-4 py-3.5 text-xs text-[#4A4A6A] max-w-[220px]"><p className="line-clamp-2" title={why}>{why || "—"}</p></td>
                        ) : <td />}
                        <td className={cn("px-4 py-3.5 text-base font-black whitespace-nowrap", view === "collected" ? "text-[#15803D]" : view === "lost" ? "text-[#4A4A6A]" : "text-[#E8540A]")}>{rupees(c.total)}</td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {pending && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); setRemindAll(c._id); }} disabled={toCheck === items.length}
                              title={toCheck === items.length ? "Check the customer on these challans first (open View)" : "Send one WhatsApp reminder for the total"}
                              aria-label={`Send one WhatsApp reminder to ${c.customer?.name ?? "this customer"}`}
                              className="mr-2 inline-flex align-middle items-center justify-center w-9 h-9 rounded-lg bg-[#E7F9EE] text-[#25D366] hover:bg-[#25D366] hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none">
                              <WhatsAppIcon size={17} />
                            </button>
                          )}
                          <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(open ? null : c._id); }} aria-expanded={open}
                            className="inline-flex align-middle items-center gap-1.5 px-3 py-2 rounded-lg bg-[#DBEAFE] text-[#1E40AF] text-xs font-bold hover:bg-[#1E40AF] hover:text-white transition-colors">
                            <Eye size={13} /> View {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="border-b border-[#E4E5EF] bg-[#F8F9FC]">
                          <td colSpan={colSpan} className="px-4 py-3">
                            <div className="bg-white rounded-xl border border-[#E4E5EF] divide-y divide-[#E4E5EF]">
                              {items.map((r) => {
                                const unconfirmed = pending && needsMatchCheck(r);
                                // Reachable if either the customer or the Booked By has a usable number.
                                const canRemind = pending && !unconfirmed && (!!whatsappReminderLink(r) || !!whatsappBookedByLink(r));
                                const shown = pending ? r.outstanding : view === "collected" ? r.recoveredTotal : r.writeOff?.amount ?? 0;
                                return (
                                  <div key={r._id} onClick={() => router.push(`/admin/losses/${r._id}`)}
                                    className="flex items-center flex-wrap gap-x-6 gap-y-2 px-4 py-3 cursor-pointer hover:bg-[#FFF3ED]">
                                    <div className="min-w-[220px] flex-1">
                                      <p className="text-sm text-[#0F0F1A]">{typeLabel(r.type)}</p>
                                      <p className="text-[10px] text-[#9090A8] font-mono">{r.lossId}{r.challan?.challanNumber ? ` · ${r.challan.challanNumber}` : ""}</p>
                                      {view === "lost" && r.writeOff?.reason && (
                                        <p className="text-[11px] text-[#4A4A6A] mt-0.5">{r.writeOff.reason}{writerOf(r) ? ` — ${writerOf(r)}` : ""}</p>
                                      )}
                                    </div>
                                    <div className="w-36">
                                      <p className="text-xs text-[#0F0F1A]">{vehicleOf(r)?.registrationNo ?? "—"}</p>
                                      <p className="text-[11px] text-[#9090A8]">{bookingOf(r) ? `#${bookingOf(r)!.bookingId}` : "No booking"}</p>
                                      {r.bookedBy?.name && <p className="text-[11px] text-[#4A4A6A]">Booked by {r.bookedBy.name}</p>}
                                    </div>
                                    <div className="w-28">
                                      <p className="text-xs text-[#4A4A6A] whitespace-nowrap">{fmtDate(r.incidentDate)}</p>
                                      {pending && <p className="text-[11px] font-semibold" style={{ color: daysColor(daysSince(r.incidentDate)) }}>{daysSince(r.incidentDate)} days</p>}
                                      {pending && remindedCount(r) > 0 && <p className="text-[10px] text-[#9090A8]">reminded {remindedCount(r)}×</p>}
                                    </div>
                                    <p className={cn("w-24 text-sm font-bold whitespace-nowrap", view === "collected" ? "text-[#15803D]" : view === "lost" ? "text-[#4A4A6A]" : "text-[#E8540A]")}>{rupees(shown)}</p>
                                    <div className="w-28">
                                      <LossStatusBadge status={r.status} />
                                      {unconfirmed && <span className="block mt-1 text-[10px] font-bold text-[#B45309] whitespace-nowrap">Check customer</span>}
                                    </div>
                                    <div className="flex gap-1.5 w-28 justify-end" onClick={(e) => e.stopPropagation()}>
                                      {pending && canLink && !unconfirmed && (
                                        <button onClick={() => setLinkFor(r._id)} title="Send a Razorpay payment link"
                                          className="w-8 h-8 rounded-lg bg-[#E0E7FF] text-[#3730A3] hover:bg-[#3730A3] hover:text-white transition-colors flex items-center justify-center">
                                          <LinkIcon size={13} />
                                        </button>
                                      )}
                                      {canRemind && (
                                        <button onClick={() => setReminderFor(r)} title="Send WhatsApp reminder"
                                          className="w-8 h-8 rounded-lg bg-[#E7F9EE] text-[#25D366] hover:bg-[#25D366] hover:text-white transition-colors flex items-center justify-center">
                                          <WhatsAppIcon size={16} />
                                        </button>
                                      )}
                                      <Link href={`/admin/losses/${r._id}`} title="Open this loss"
                                        className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition-colors flex items-center justify-center">
                                        <Eye size={13} />
                                      </Link>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && rows.length > 0 && (
          <div className="flex items-center justify-between flex-wrap gap-3 px-6 py-4 border-t border-[#E4E5EF]">
            <p className="text-[#9090A8] text-sm">
              Showing {(page - 1) * pageSize + 1}–{(page - 1) * pageSize + rows.length} of {count} customers · Page {page} of {pages}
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
