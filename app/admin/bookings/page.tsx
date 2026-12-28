"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search, Download, Eye, ChevronLeft, ChevronRight,
  Calendar, CheckCircle, Activity, Clock, XCircle, PhoneCall, Loader2, Trash2,
} from "lucide-react";
import { bookingsApi, teamApi } from "@/lib/api";
import toast from "react-hot-toast";
import { isSuperAdmin } from "@/lib/adminPermissions";

interface Booking {
  _id: string;
  bookingId: string;
  userId?: { name?: string; mobile?: string };
  carId?: { name?: string; type?: string; registrationNo?: string };
  cityId?: { name?: string };
  startTime: string;
  endTime: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue?: number;
  discount?: number;
  closingBill?: { closedAt?: string; discountAmount?: number; discountType?: "fixed" | "percentage"; discountValue?: number };
  paymentMode: string;
  status: "pending" | "confirmed" | "active" | "completed" | "cancelled";
  bookedBy?: string;
  createdAt: string;
}

const UNASSIGNED_BOOKED_BY = "__unassigned__";

const statusColors: Record<string, { bg: string; text: string }> = {
  confirmed: { bg: "#D1FAE5", text: "#065F46" },
  active:    { bg: "#DBEAFE", text: "#1E40AF" },
  completed: { bg: "#F1F2F7", text: "#4A4A6A" },
  pending:   { bg: "#FEF3C7", text: "#92400E" },
  cancelled: { bg: "#FEE2E2", text: "#991B1B" },
};

const fmtDate = (d: string) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const fmtMode = (m: string) =>
  m === "online" ? "Online" : m === "offline_cash" ? "Cash" : m === "offline_qr" ? "QR/UPI" : m;

function AdminBookingsContent() {
  // The Team Booking Report links here with its filters in the URL.
  const searchParams = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ confirmed: 0, active: 0, pending: 0, completed: 0, cancelled: 0, dropOffs: 0, closed: 0, billPending: 0 });
  const [pages, setPages] = useState(1);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "All");
  const [fromDate, setFromDate] = useState(searchParams.get("from") || "");
  const [toDate, setToDate] = useState(searchParams.get("to") || "");
  const [bookedByFilter, setBookedByFilter] = useState(searchParams.get("bookedBy") || "");
  const [teamNames, setTeamNames] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [canDeleteBooking, setCanDeleteBooking] = useState(false);

  useEffect(() => { setCanDeleteBooking(isSuperAdmin()); }, []);

  useEffect(() => {
    teamApi.getAll()
      .then(({ data }) => setTeamNames((data.data || []).map((m: { name: string }) => m.name)))
      .catch(() => setTeamNames([]));
  }, []);

  // Debounce the raw typed value — fetch only reacts to debouncedSearch, so
  // typing doesn't fire a request per keystroke (that's what was causing the
  // list to flicker/reload on every letter).
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  // Jump back to page 1 whenever a filter actually changes the result set —
  // page itself isn't in this list, so it doesn't re-trigger itself.
  useEffect(() => { setPage(1); }, [debouncedSearch, statusFilter, fromDate, toDate, bookedByFilter]);

  // The filters on screen; the list and the CSV export both use them.
  const filterParams = useCallback(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (statusFilter === "Drop-offs") params.dropOffs = "true";
    else if (statusFilter === "Closed") { params.status = "completed"; params.billStatus = "closed"; }
    else if (statusFilter === "Bill pending") { params.status = "completed"; params.billStatus = "pending"; }
    else if (statusFilter !== "All") params.status = statusFilter.toLowerCase();
    if (fromDate) params.from = fromDate;
    if (toDate) params.to = toDate;
    if (bookedByFilter) params.bookedBy = bookedByFilter;
    return params;
  }, [debouncedSearch, statusFilter, fromDate, toDate, bookedByFilter]);

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 15, withCounts: "true", ...filterParams() };

      const { data } = await bookingsApi.getAll(params);
      setBookings(data.data || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      if (data.counts) setCounts(data.counts);
    } catch {
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [filterParams, page]);

  useEffect(() => { fetch(); }, [fetch]);

  const isDropOff = (b: Booking) => b.status === "pending" && b.amountPaid === 0;

  const deleteBooking = async (b: Booking) => {
    if (!confirm(`Delete booking #${b.bookingId || b._id.slice(-8).toUpperCase()}? It'll disappear from all lists but the record is kept, not erased.`)) return;
    setDeletingId(b._id);
    try {
      await bookingsApi.remove(b._id);
      setBookings(prev => prev.filter(x => x._id !== b._id));
      setTotal(t => t - 1);
      toast.success("Booking deleted");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to delete booking");
    } finally {
      setDeletingId(null);
    }
  };

  const [exporting, setExporting] = useState(false);
  const filtered = Object.keys(filterParams()).length > 0;

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await bookingsApi.exportCsv(filterParams());
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      const who = bookedByFilter && bookedByFilter !== UNASSIGNED_BOOKED_BY ? `-${bookedByFilter.trim().replace(/\s+/g, "-").toLowerCase()}` : bookedByFilter ? "-not-assigned" : "";
      a.href = url; a.download = `bookings${who}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
      toast.success(filtered ? `Exported ${total} filtered booking${total === 1 ? "" : "s"}` : "Exported all bookings");
    } catch {
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Bookings</h1>
          <p className="text-[#9090A8] text-sm">{total} total bookings</p>
        </div>
        <button
          onClick={handleExport}
          disabled={exporting || total === 0}
          title={filtered ? "Exports the bookings matching the filters below" : "Exports every booking"}
          className="flex items-center gap-2 border-[1.5px] border-[#E8540A] text-[#E8540A] px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#FFF3ED] transition-colors disabled:opacity-50"
        >
          {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} {filtered ? `Export ${total} filtered` : "Export CSV"}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8 gap-3">
        {[
          { label: "Confirmed", count: counts.confirmed, icon: CheckCircle, color: "#10B981", bg: "#D1FAE5" },
          { label: "Active",    count: counts.active,    icon: Activity,     color: "#3B82F6", bg: "#DBEAFE" },
          { label: "Pending",   count: counts.pending,   icon: Clock,        color: "#F59E0B", bg: "#FEF3C7" },
          { label: "Drop-offs", count: counts.dropOffs,  icon: PhoneCall,    color: "#EF4444", bg: "#FEE2E2" },
          { label: "Completed", count: counts.completed, icon: Calendar,     color: "#9090A8", bg: "#F1F2F7" },
          { label: "Closed",       count: counts.closed,      icon: CheckCircle, color: "#059669", bg: "#D1FAE5" },
          { label: "Bill pending", count: counts.billPending, icon: Clock,       color: "#D97706", bg: "#FEF3C7" },
          { label: "Cancelled", count: counts.cancelled, icon: XCircle,      color: "#EF4444", bg: "#FEE2E2" },
        ].map(({ label, count, icon: Icon, color, bg }) => (
          <button
            key={label}
            onClick={() => { setStatusFilter(label); setPage(1); }}
            className={`bg-white rounded-2xl border p-4 flex items-center gap-3 hover:shadow-md transition-all text-left ${statusFilter === label ? "border-[#E8540A] shadow-[0_0_0_1px_#E8540A]" : "border-[#E4E5EF]"}`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
              <Icon size={16} style={{ color }} />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F0F1A] font-syne leading-none">{count}</p>
              <p className="text-[#9090A8] text-[10px] font-semibold uppercase tracking-wider mt-0.5">{label}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 flex flex-wrap gap-4">
        <div className="relative flex-1 min-w-64">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input
            type="text"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by booking ID, customer..."
            className="w-full pl-9 pr-4 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
          className="border-[1.5px] border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:border-[#E8540A] outline-none bg-white"
        >
          {["All", "Pending", "Confirmed", "Active", "Drop-offs", "Completed", "Closed", "Bill pending", "Cancelled"].map(s => <option key={s}>{s}</option>)}
        </select>
        <select
          aria-label="Team member"
          value={bookedByFilter}
          onChange={e => { setBookedByFilter(e.target.value); setPage(1); }}
          className="border-[1.5px] border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:border-[#E8540A] outline-none bg-white"
        >
          <option value="">All Team Members</option>
          <option value={UNASSIGNED_BOOKED_BY}>Not assigned</option>
          {bookedByFilter && bookedByFilter !== UNASSIGNED_BOOKED_BY && !teamNames.includes(bookedByFilter) && (
            <option value={bookedByFilter}>{bookedByFilter}</option>
          )}
          {teamNames.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={e => { setFromDate(e.target.value); setPage(1); }}
          className="border-[1.5px] border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:border-[#E8540A] outline-none"
        />
        <input
          type="date"
          value={toDate}
          onChange={e => { setToDate(e.target.value); setPage(1); }}
          className="border-[1.5px] border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:border-[#E8540A] outline-none"
        />
      </div>

      {statusFilter === "Drop-offs" && (
        <div className="flex items-center gap-2 bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold px-4 py-3 rounded-xl">
          <PhoneCall size={14} /> These customers reached the payment page but never paid — call them to help finish the booking.
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-[#9090A8]">
            <Loader2 size={20} className="animate-spin" /> Loading bookings...
          </div>
        ) : bookings.length === 0 ? (
          <div className="py-20 text-center text-[#9090A8]">
            <Calendar size={36} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">No bookings found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {["Booking ID", "Customer", "Car", "Period", "Team Member", "Amount", "Discount", "Paid", "Due", "Mode", "Status", "Action"].map(h => (
                    <th key={h} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookings.map((b, i) => {
                  // "Closed" is a completed booking whose closing bill exists.
                  const isCompleted = b.status === "completed";
                  const billClosed = isCompleted && !!b.closingBill?.closedAt;
                  const s = isCompleted ? (billClosed ? { bg: "#D1FAE5", text: "#065F46" } : { bg: "#FEF3C7", text: "#92400E" }) : (statusColors[b.status] || statusColors.pending);
                  const statusText = isCompleted ? (billClosed ? "Closed" : "Bill pending") : b.status;
                  return (
                    <tr key={b._id} className={`border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors ${i % 2 === 1 ? "bg-[#F8F9FC]/50" : ""}`}>
                      <td className="px-4 py-4 font-mono text-[11px] text-[#4A4A6A] max-w-[180px]">
                        <div className="truncate">{b.bookingId || b._id.slice(-8).toUpperCase()}</div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-semibold text-[#0F0F1A] text-sm">{b.userId?.name || "—"}</p>
                        <p className="text-[#9090A8] text-xs">{(b.userId?.mobile && !b.userId.mobile.startsWith("google_")) ? b.userId.mobile : "Google user"}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-[#0F0F1A] text-sm">{b.carId?.name || "—"}</p>
                        <p className="text-[#9090A8] text-xs">
                          {[b.carId?.registrationNo, b.cityId?.name].filter(Boolean).join(" · ")}
                        </p>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <p className="text-[#4A4A6A] text-xs">{fmtDate(b.startTime)}</p>
                        <p className="text-[#9090A8] text-xs">→ {fmtDate(b.endTime)}</p>
                      </td>
                      <td className="px-4 py-4 text-[#4A4A6A] text-xs whitespace-nowrap">{b.bookedBy?.trim() || "—"}</td>
                      <td className="px-4 py-4 font-bold text-[#0F0F1A] text-sm whitespace-nowrap">
                        Rs. {b.totalAmount?.toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {(() => {
                          const totalDiscount = (b.discount || 0) + (b.closingBill?.discountAmount || 0);
                          if (totalDiscount <= 0) return <span className="text-xs text-[#9090A8]">—</span>;
                          return <span className="text-xs font-semibold text-[#059669]">- Rs. {totalDiscount.toLocaleString("en-IN")}</span>;
                        })()}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${(b.balanceDue ?? (b.totalAmount - b.amountPaid)) <= 0 ? "text-[#10B981]" : "text-[#F59E0B]"}`}>
                          Rs. {b.amountPaid?.toLocaleString("en-IN")}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {(() => {
                          // Prefer balanceDue — it's kept in sync with the closing-bill
                          // settlement once a booking is closed (extra charges/late
                          // fees/discount), unlike totalAmount - amountPaid which stays
                          // frozen at the original pre-closing estimate.
                          const due = b.balanceDue ?? (b.totalAmount - b.amountPaid);
                          if (due > 0) {
                            return <span className="text-xs font-bold text-[#EF4444]">Rs. {due.toLocaleString("en-IN")}</span>;
                          }
                          if (due < 0) {
                            return <span className="text-xs font-bold text-[#7C3AED]">Refund Rs. {Math.abs(due).toLocaleString("en-IN")}</span>;
                          }
                          return <span className="text-xs font-semibold text-[#10B981]">Paid</span>;
                        })()}
                      </td>
                      <td className="px-4 py-4 text-[#4A4A6A] text-xs">{fmtMode(b.paymentMode)}</td>
                      <td className="px-4 py-4">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full capitalize whitespace-nowrap" style={{ backgroundColor: s.bg, color: s.text }}>
                          {statusText}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex gap-1.5">
                          <a
                            href={`/admin/bookings/${b._id}`}
                            className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition-colors flex items-center justify-center"
                          >
                            <Eye size={14} />
                          </a>
                          {isDropOff(b) ? (
                            <a
                              href={`tel:${b.userId?.mobile || ""}`}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B] text-[11px] font-bold hover:bg-[#EF4444] hover:text-white transition-colors whitespace-nowrap"
                            >
                              <PhoneCall size={11} /> Call
                            </a>
                          ) : (b.status === "pending" || b.status === "confirmed") ? (
                            <a
                              href={`/admin/bookings/${b._id}`}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold hover:bg-[#10B981] hover:text-white transition-colors whitespace-nowrap"
                            >
                              Received
                            </a>
                          ) : null}
                          {canDeleteBooking && (
                            <button onClick={() => deleteBooking(b)} disabled={deletingId === b._id} title="Delete"
                              className="w-8 h-8 rounded-lg bg-[#FEE2E2] text-[#991B1B] hover:bg-[#EF4444] hover:text-white transition-colors flex items-center justify-center disabled:opacity-50">
                              {deletingId === b._id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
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

        {/* Pagination */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#E4E5EF]">
          <p className="text-[#9090A8] text-sm">
            Page {page} of {pages} · {total} total
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] transition-colors disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>
            <button className="w-9 h-9 rounded-xl bg-[#E8540A] text-white font-bold text-sm">{page}</button>
            <button
              onClick={() => setPage(p => Math.min(pages, p + 1))}
              disabled={page >= pages}
              className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] transition-colors disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminBookingsPage() {
  return (
    <Suspense fallback={null}>
      <AdminBookingsContent />
    </Suspense>
  );
}
