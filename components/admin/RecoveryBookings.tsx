"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, Loader2, RefreshCw, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import BookedByFilter from "@/components/admin/BookedByFilter";
import RecoveryTiles from "@/components/admin/RecoveryTiles";
import { lossesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { rupees } from "@/lib/losses";

type Stage = "running" | "upcoming" | "completed" | "closed";
interface Row {
  bookingId: string;
  bookingCode: string;
  kind: "car" | "tempo";
  stage: Stage;
  customer: string;
  mobile: string;
  car: string;
  regNo: string;
  bookedBy: string;
  total: number;
  received: number;
  pending: number;
  writtenOff: number;
}
interface Data {
  rows: Row[];
  byStage: Record<Stage, { count: number; amount: number }>;
  totals: { count: number; pending: number };
  shown: { count: number; total: number; received: number; pending: number };
}

const STAGES: { value: "" | Stage; label: string; note: string; color: string; bg: string }[] = [
  { value: "", label: "All", note: "Every stage", color: "#0F0F1A", bg: "#F1F2F7" },
  { value: "running", label: "Running", note: "Trip in progress", color: "#1D4ED8", bg: "#DBEAFE" },
  { value: "upcoming", label: "Upcoming", note: "Booked, not started", color: "#B45309", bg: "#FEF3C7" },
  { value: "completed", label: "Completed", note: "Trip over, bill not closed", color: "#7C3AED", bg: "#EDE9FE" },
  { value: "closed", label: "Closed", note: "Bill generated", color: "#15803D", bg: "#DCFCE7" },
];
const PAGE = 20;

// Every booking that still has money to collect — running, upcoming, completed or
// closed — with its total, what has been received and what is left. Built from the
// bookings themselves, so it matches Reports → Settlements.
export default function RecoveryBookings() {
  const router = useRouter();
  const sp = useSearchParams();
  // The filters and page live in the URL, so coming back from a booking (Back
  // button or browser back) lands on the same list, same filters, same page.
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<"" | Stage>(() => { const s = sp.get("stage"); return STAGES.some((x) => x.value === s) ? (s as Stage) : ""; });
  const [search, setSearch] = useState(() => sp.get("q") || "");
  const [query, setQuery] = useState(() => (sp.get("q") || "").trim());
  const [bookedBy, setBookedBy] = useState(() => sp.get("bookedBy") || "");
  const [page, setPage] = useState(() => Math.max(1, parseInt(sp.get("page") || "1", 10) || 1));
  const [tilesKey, setTilesKey] = useState(0);

  useEffect(() => {
    if (search.trim() === query) return; // nothing typed since the list was loaded (e.g. restored from the URL)
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search, query]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (stage) params.stage = stage;
      if (query) params.search = query;
      if (bookedBy) params.bookedBy = bookedBy;
      const { data } = await lossesApi.recoveryBookings(params);
      setData(data.data);
    } catch { /* keep the last list */ } finally { setLoading(false); }
  }, [stage, query, bookedBy]);
  useEffect(() => { load(); }, [load]);

  const listUrl = useMemo(() => {
    const p = new URLSearchParams({ view: "bookings" });
    if (stage) p.set("stage", stage);
    if (query) p.set("q", query);
    if (bookedBy) p.set("bookedBy", bookedBy);
    if (page > 1) p.set("page", String(page));
    return `/admin/losses/recovery?${p.toString()}`;
  }, [stage, query, bookedBy, page]);
  useEffect(() => { router.replace(listUrl, { scroll: false }); }, [listUrl, router]);

  const rows = data?.rows || [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  useEffect(() => { if (data && page > pages) setPage(pages); }, [data, page, pages]); // e.g. a write-off emptied the last page
  const slice = useMemo(() => rows.slice((page - 1) * PAGE, page * PAGE), [rows, page]);
  const chip = (s: Stage) => STAGES.find((x) => x.value === s)!;

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A]">Recovery Queue</h1>
          <p className="text-sm text-[#4A4A6A] mt-0.5">
            All bookings with money still to collect — {data ? `${data.totals.count} bookings · ${rupees(data.totals.pending)} pending` : "loading…"}
          </p>
          <p className="text-xs text-[#9090A8] mt-0.5">Running, upcoming, completed and closed bookings together. Bookings written off in the Recovery Queue are not listed here — see Lost / Written-Off.</p>
        </div>
        <button onClick={() => { load(); setTilesKey((k) => k + 1); }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      <RecoveryTiles active="bookings" refreshKey={tilesKey} />

      <div className="flex flex-wrap gap-2">
        {STAGES.map((s) => {
          const part = s.value ? data?.byStage[s.value] : data ? { count: data.totals.count, amount: data.totals.pending } : undefined;
          const on = stage === s.value;
          return (
            <button key={s.value || "all"} onClick={() => { setStage(s.value); setPage(1); }} aria-pressed={on}
              className={cn("text-left rounded-xl border-[1.5px] px-3.5 py-2.5 bg-white transition-all hover:shadow-sm", on ? "shadow-sm" : "border-[#E4E5EF]")}
              style={on ? { borderColor: s.color } : undefined}>
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: s.color }}>{s.label}</p>
              <p className="text-lg font-black text-[#0F0F1A] leading-tight">{part ? rupees(part.amount) : "—"}</p>
              <p className="text-[11px] text-[#9090A8]">{part ? `${part.count} booking${part.count === 1 ? "" : "s"} · ` : ""}{s.note}</p>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, mobile, vehicle, booking ID, booked by..."
            className="w-full pl-9 pr-9 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
          {search && (
            <button onClick={() => setSearch("")} title="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9090A8] hover:text-[#4A4A6A]"><X size={14} /></button>
          )}
        </div>
        <BookedByFilter value={bookedBy} onChange={(v) => { setBookedBy(v); setPage(1); }} />
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading && !data ? (
          <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#E8540A]" /></div>
        ) : rows.length === 0 ? (
          <p className="text-center text-sm text-[#9090A8] py-16">No bookings with pending amount{query || stage || bookedBy ? " for this filter" : ""}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F8F9FC] text-[11px] font-bold uppercase tracking-wide text-[#4A4A6A]">
                  {["Booking", "Customer", "Vehicle", "Booked by", "Total", "Received", "Pending", ""].map((h, i) => (
                    <th key={i} className={cn("px-4 py-3 whitespace-nowrap", i >= 4 && i <= 6 && "text-right")}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F2F7]">
                {slice.map((r) => {
                  const st = chip(r.stage);
                  return (
                    <tr key={`${r.kind}-${r.bookingId}`} className="hover:bg-[#FAFAFD]">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-[#4A4A6A]">#{r.bookingCode}{r.kind === "tempo" && <span className="ml-1 text-[9px] font-bold text-[#7C3AED]">TEMPO</span>}</p>
                        <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                      </td>
                      <td className="px-4 py-3"><p className="text-sm font-bold text-[#0F0F1A]">{r.customer}</p><p className="text-xs text-[#9090A8]">{r.mobile}</p></td>
                      <td className="px-4 py-3"><p className="text-sm text-[#0F0F1A]">{r.car || "—"}</p><p className="text-xs text-[#9090A8]">{r.regNo}</p></td>
                      <td className="px-4 py-3 text-sm text-[#4A4A6A] whitespace-nowrap">{r.bookedBy || "—"}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-[#0F0F1A] text-right whitespace-nowrap">{rupees(r.total)}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-[#15803D] text-right whitespace-nowrap">{rupees(r.received)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <p className={cn("text-base font-black", r.pending > 0 ? "text-[#C2410C]" : "text-[#9090A8]")}>{rupees(r.pending)}</p>
                        {r.writtenOff > 0 && <p className="text-[10px] font-semibold text-[#B45309]">{rupees(r.writtenOff)} written off</p>}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`${r.kind === "tempo" ? "/admin/tempo-admin/bookings" : "/admin/bookings"}/${r.bookingId}?from=${encodeURIComponent(listUrl)}`} title="View booking — record a payment here"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EEF2FF] text-[#4338CA] text-xs font-bold hover:bg-[#E0E7FF]"><Eye size={13} /> View</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {data && (
                <tfoot>
                  <tr className="bg-[#F8F9FC] text-sm font-black text-[#0F0F1A]">
                    <td className="px-4 py-3" colSpan={4}>{stage || query ? "Filtered" : "All"} · {data.shown.count} booking{data.shown.count === 1 ? "" : "s"}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{rupees(data.shown.total)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-[#15803D]">{rupees(data.shown.received)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-[#C2410C]">{rupees(data.shown.pending)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {rows.length > PAGE && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#E4E5EF] text-xs text-[#4A4A6A]">
            <span>Page {page} of {pages}</span>
            <div className="flex gap-1.5">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="p-1.5 rounded-lg border border-[#E4E5EF] disabled:opacity-40"><ChevronLeft size={14} /></button>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="p-1.5 rounded-lg border border-[#E4E5EF] disabled:opacity-40"><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
