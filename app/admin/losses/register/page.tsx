"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Search, Eye, ChevronLeft, ChevronRight, Loader2, ClipboardList, RefreshCw, Plus, Download, X } from "lucide-react";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import DatePicker from "@/components/ui/DatePicker";
import { canAdd } from "@/lib/adminPermissions";
import { cn } from "@/lib/utils";
import { LOSS_TYPES, STATUS_META, SOURCE_LABEL, LossRecord, LossStatus, typeLabel, rupees, fmtDate, lossCost, vehicleOf, bookingOf } from "@/lib/losses";
import StatusBadge from "@/components/admin/LossStatusBadge";

// Every status that can still carry a net loss (anything not fully recovered).
const WITH_NET_LOSS = "open,recovering,partially_recovered,written_off";
// Not a status: every record where some money has come back.
const ANY_RECOVERY = "any_recovery";

export default function LossRegisterPage() {
  return (
    <Suspense fallback={null}>
      <LossRegister />
    </Suspense>
  );
}

function LossRegister() {
  const sp = useSearchParams();
  const router = useRouter();
  // Car / customer filters arrive from dashboard links; shown as a removable chip.
  const carId = sp.get("carId") || "";
  const tempoId = sp.get("tempoId") || "";
  const userId = sp.get("userId") || "";
  const cityId = sp.get("cityId") || "";
  const companyLiability = sp.get("companyLiability") === "true";
  const [vehicleType, setVehicleType] = useState(sp.get("vehicleType") || "");
  const [rows, setRows] = useState<LossRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState("");
  const [type, setType] = useState(sp.get("type") || "");
  const [status, setStatus] = useState(sp.get("hasRecovery") === "true" ? ANY_RECOVERY : sp.get("status") || "");
  const [from, setFrom] = useState(sp.get("from") || "");
  const [to, setTo] = useState(sp.get("to") || "");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [totals, setTotals] = useState({ cost: 0, recovered: 0, netLoss: 0, outstanding: 0 });

  const params = useCallback(() => {
    const p: Record<string, string> = {};
    if (search.trim()) p.search = search.trim();
    if (type) p.type = type;
    if (status === ANY_RECOVERY) p.hasRecovery = "true";
    else if (status) p.status = status;
    if (from) p.from = from;
    if (to) p.to = to;
    if (carId) p.carId = carId;
    if (cityId) p.cityId = cityId;
    if (companyLiability) p.companyLiability = "true";
    if (tempoId) p.tempoId = tempoId;
    if (userId) p.userId = userId;
    if (vehicleType) p.vehicleType = vehicleType;
    return p;
  }, [search, type, status, from, to, carId, tempoId, userId, vehicleType, cityId, companyLiability]);

  const load = useCallback((pg = 1) => {
    setLoading(true);
    lossesApi.list({ ...params(), page: pg, limit: 20 })
      .then(({ data }) => {
        setRows(data.data || []);
        setTotal(data.total || 0);
        setPages(data.pages || 1);
        setTotals(data.totals || { cost: 0, recovered: 0, netLoss: 0, outstanding: 0 });
      })
      .catch(() => toast.error("Failed to load loss register"))
      .finally(() => setLoading(false));
  }, [params]);

  useEffect(() => { setPage(1); load(1); }, [type, status, from, to, carId, tempoId, userId, vehicleType, cityId, companyLiability]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(() => { setPage(1); load(1); }, 400);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the address bar in step with the filters, so a refresh or a shared
  // link shows what is on screen.
  useEffect(() => {
    const query = new URLSearchParams(params()).toString();
    window.history.replaceState(null, "", `/admin/losses/register${query ? `?${query}` : ""}`);
  }, [params]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { data } = await lossesApi.exportCsv(params());
      const url = URL.createObjectURL(data as Blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `loss-register-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const go = (p: number) => { setPage(p); load(p); };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Loss Register</h1>
          <p className="text-[#9090A8] text-sm">Every loss on the fleet and what has been recovered</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => load(page)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
          <button onClick={exportCsv} disabled={exporting} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC] disabled:opacity-50">
            {exporting ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />} Export CSV
          </button>
          {canAdd("lossManagement") && (
            <Link href="/admin/losses/new" className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8540A] text-white text-xs font-bold hover:bg-[#d14a08]">
              <Plus size={12} /> Report Loss
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Click a tile to filter the list by the matching statuses (click again to clear). */}
        {[
          { label: "Total Cost", value: totals.cost, color: "#0F0F1A", filter: "" },
          { label: "Recovered", value: totals.recovered, color: "#065F46", filter: ANY_RECOVERY },
          { label: "Net Loss", value: totals.netLoss, color: "#B91C1C", filter: WITH_NET_LOSS },
          { label: "Still to Recover", value: totals.outstanding, color: "#E8540A", filter: "open,recovering" },
        ].map((t) => {
          const active = status === t.filter;
          return (
            <button key={t.label} type="button" onClick={() => setStatus(active ? "" : t.filter)}
              className={cn("text-left bg-white rounded-2xl border p-4 transition-all",
                active ? "ring-2" : "border-[#E4E5EF] hover:border-[#9090A8]")}
              style={active ? { borderColor: t.color, ["--tw-ring-color" as string]: `${t.color}26` } : undefined}>
              <p className="text-2xl font-black font-syne leading-none" style={{ color: t.color }}>{rupees(t.value)}</p>
              <p className="text-[#9090A8] text-[10px] font-semibold uppercase tracking-wider mt-1">{t.label} — filtered</p>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-56">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search loss ID, customer, car, booking, challan..."
            className="w-full pl-9 pr-4 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
        </div>
        <div className="w-40">
          <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">Type</label>
          <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm bg-white">
            <option value="">All types</option>
            {LOSS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="w-44">
          <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm bg-white">
            <option value="">All statuses</option>
            <option value={ANY_RECOVERY}>Any money recovered</option>
            <option value="open,recovering">Not closed</option>
            <option value={WITH_NET_LOSS}>With a net loss</option>
            {(Object.keys(STATUS_META) as LossStatus[]).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
        </div>
        <div className="w-40">
          <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">Incident From</label>
          <DatePicker value={from} onChange={(v) => setFrom(v || "")} placeholder="Any date" />
        </div>
        <div className="w-40">
          <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">Incident To</label>
          <DatePicker value={to} onChange={(v) => setTo(v || "")} minDate={from || undefined} placeholder="Any date" />
        </div>
        <div className="w-36">
          <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">Vehicle</label>
          <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm bg-white">
            <option value="">Cars & Tempos</option>
            <option value="car">Cars</option>
            <option value="tempo">Tempo Travellers</option>
          </select>
        </div>
        {(carId || tempoId || userId || cityId || companyLiability) && (
          <button onClick={() => router.replace("/admin/losses/register")}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#FFF3ED] text-[#E8540A] text-xs font-bold">
            {carId || tempoId ? "One vehicle" : userId ? "One customer" : cityId ? "One city" : "Company liability"} <X size={12} />
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]">
            <Loader2 size={20} className="animate-spin" /> Loading loss records...
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <ClipboardList size={32} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">No loss records found</p>
            <p className="text-xs mt-1">Records appear when a booking is closed with damage or challan charges, or when you report one</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {["Loss ID", "Date", "Type", "Vehicle", "Customer / Booking", "Cost", "Recovered", "Outstanding", "Status", ""].map((h) => (
                    <th key={h} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r._id} onClick={() => router.push(`/admin/losses/${r._id}`)}
                    className={cn("border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors cursor-pointer", i % 2 === 1 ? "bg-[#F8F9FC]/50" : "")}>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs text-[#4A4A6A] font-bold whitespace-nowrap">{r.lossId}</p>
                      <p className="text-[10px] text-[#9090A8]">{SOURCE_LABEL[r.source]}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4A4A6A] whitespace-nowrap">{fmtDate(r.incidentDate)}</td>
                    <td className="px-4 py-3.5 text-sm text-[#0F0F1A] whitespace-nowrap">
                      {typeLabel(r.type)}
                      {r.challan?.challanNumber && <p className="text-[10px] text-[#9090A8] font-mono">{r.challan.challanNumber}</p>}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#0F0F1A] text-sm">{vehicleOf(r)?.name ?? "—"}</p>
                      <p className="text-[#9090A8] text-xs">{vehicleOf(r)?.registrationNo ?? ""}{r.vehicleType === "tempo" ? " · Tempo" : ""}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      {r.companyLiability ? (
                        <span className="text-xs font-semibold text-[#4A4A6A]">Company liability</span>
                      ) : (
                        <>
                          <p className="font-semibold text-[#0F0F1A] text-sm">{r.userId?.name ?? "—"}</p>
                          <p className="text-[#9090A8] text-xs">{bookingOf(r) ? `#${bookingOf(r)!.bookingId}` : r.userId?.mobile ?? ""}</p>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#0F0F1A] text-sm whitespace-nowrap">
                      {rupees(lossCost(r))}
                      {(r.actualCost === undefined || r.actualCost === null) && <span className="block text-[10px] font-normal text-[#9090A8]">estimate</span>}
                    </td>
                    <td className="px-4 py-3.5 text-sm text-[#065F46] whitespace-nowrap">{rupees(r.recoveredTotal)}</td>
                    <td className="px-4 py-3.5 text-sm font-semibold whitespace-nowrap" style={{ color: r.outstanding > 0 ? "#E8540A" : "#9090A8" }}>{rupees(r.outstanding)}</td>
                    <td className="px-4 py-3.5"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3.5">
                      <Link href={`/admin/losses/${r._id}`} title="Open"
                        className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition-colors flex items-center justify-center">
                        <Eye size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && rows.length > 0 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-[#E4E5EF]">
            <p className="text-[#9090A8] text-sm">Showing {rows.length} of {total} · Page {page} of {pages}</p>
            <div className="flex gap-2">
              <button onClick={() => go(page - 1)} disabled={page === 1}
                className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] disabled:opacity-40">
                <ChevronLeft size={16} />
              </button>
              <span className="w-9 h-9 rounded-xl bg-[#E8540A] text-white font-bold text-sm flex items-center justify-center">{page}</span>
              <button onClick={() => go(page + 1)} disabled={page >= pages}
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
