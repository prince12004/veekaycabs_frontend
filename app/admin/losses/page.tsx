"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Loader2, RefreshCw, TrendingDown, ShieldCheck, Wallet, Percent, ArrowRight } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import DatePicker from "@/components/ui/DatePicker";
import { typeLabel, rupees } from "@/lib/losses";
import LossDowntimeTab from "@/components/admin/LossDowntimeTab";
import LossDiscountsTab from "@/components/admin/LossDiscountsTab";

interface Summary {
  totals: { count: number; cost: number; recovered: number; writtenOff: number; netLoss: number; outstanding: number; recoveryRate: number };
  statusCounts: Record<string, number>;
  byType: { type: string; count: number; cost: number; recovered: number; netLoss: number }[];
  byCar: { _id: string; carId?: string; tempoId?: string; vehicleType: "car" | "tempo"; name?: string; registrationNo?: string; count: number; cost: number; netLoss: number; outstanding: number }[];
  byCity: { cityId: string; name: string; count: number; cost: number; netLoss: number }[];
  topCustomers: { _id: string; name?: string; mobile?: string; isBlocked?: boolean; count: number; outstanding: number }[];
  ageing: { bucket: string; count: number; outstanding: number }[];
  monthly: { month: string; cost: number; recovered: number; count: number }[];
}

const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};
const yearAgo = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  d.setDate(1);
  return d.toISOString().slice(0, 10);
};

const th = "px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap";
const td = "px-4 py-3 text-sm whitespace-nowrap";

type Tab = "overview" | "downtime" | "discounts";
const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Losses" },
  { key: "downtime", label: "Downtime" },
  { key: "discounts", label: "Discounts & Cancellations" },
];

export default function LossDashboardPage() {
  return (
    <Suspense fallback={null}>
      <LossDashboard />
    </Suspense>
  );
}

function LossDashboard() {
  const sp = useSearchParams();
  const router = useRouter();
  const initialTab = sp.get("tab");
  const [tab, setTabState] = useState<Tab>(initialTab === "downtime" || initialTab === "discounts" ? initialTab : "overview");
  // Tab lives in the URL so a reload or a shared link opens the same view.
  const setTab = (t: Tab) => { setTabState(t); router.replace(t === "overview" ? "/admin/losses" : `/admin/losses?tab=${t}`); };
  const [from, setFrom] = useState(yearAgo());
  const [to, setTo] = useState("");
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    const p: Record<string, string> = {};
    if (from) p.from = from;
    if (to) p.to = to;
    if (tab !== "overview") { setLoading(false); return; }
    lossesApi.summary(p)
      .then(({ data }) => setData(data.data))
      .catch(() => toast.error("Failed to load loss dashboard"))
      .finally(() => setLoading(false));
  }, [from, to, tab]);
  useEffect(() => { load(); }, [load]);

  const t = data?.totals;
  const tiles = [
    { label: "Total Loss", value: rupees(t?.cost), sub: `${t?.count ?? 0} records`, icon: TrendingDown, color: "#B91C1C", bg: "#FEE2E2" },
    { label: "Recovered", value: rupees(t?.recovered), sub: "from customers, deposits, insurance", icon: ShieldCheck, color: "#065F46", bg: "#D1FAE5" },
    { label: "Net Loss", value: rupees(t?.netLoss), sub: `incl. ${rupees(t?.writtenOff)} written off`, icon: Wallet, color: "#E8540A", bg: "#FFF3ED" },
    { label: "Recovery Rate", value: `${t?.recoveryRate ?? 0}%`, sub: `${rupees(t?.outstanding)} still to recover`, icon: Percent, color: "#1E40AF", bg: "#DBEAFE" },
  ];
  const ageMax = Math.max(1, ...(data?.ageing.map((a) => a.outstanding) ?? [1]));

  // Everything on this tab opens the matching list, keeping the date range.
  const reg = (params: Record<string, string> = {}) => {
    const q = new URLSearchParams(params);
    if (from && !q.has("from")) q.set("from", from);
    if (to && !q.has("to")) q.set("to", to);
    const qs = q.toString();
    return `/admin/losses/register${qs ? `?${qs}` : ""}`;
  };
  const tileHref: Record<string, string> = {
    "Total Loss": reg(),
    "Recovered": reg({ status: "recovered" }),
    "Net Loss": reg({ status: "open,recovering,partially_recovered,written_off" }),
    "Recovery Rate": "/admin/losses/recovery",
  };
  const rowCls = "border-b border-[#E4E5EF] cursor-pointer hover:bg-[#FFF3ED] transition-colors";
  const monthRange = (m: string) => {
    const [y, mo] = m.split("-").map(Number);
    const last = new Date(y, mo, 0).getDate();
    return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}` };
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Loss Dashboard</h1>
          <p className="text-[#9090A8] text-sm">Damage, challans and unpaid dues — what they cost and what came back</p>
          <div className="flex gap-1 bg-white border border-[#E4E5EF] p-1 rounded-xl mt-3 w-fit">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${tab === t.key ? "bg-[#E8540A] text-white" : "text-[#4A4A6A] hover:bg-[#F8F9FC]"}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-3 flex-wrap">
          <div className="w-40">
            <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">From</label>
            <DatePicker value={from} onChange={(v) => setFrom(v || "")} placeholder="Any date" />
          </div>
          <div className="w-40">
            <label className="block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5">To</label>
            <DatePicker value={to} onChange={(v) => setTo(v || "")} minDate={from || undefined} placeholder="Today" />
          </div>
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {tab === "downtime" ? <LossDowntimeTab from={from} to={to} /> : tab === "discounts" ? <LossDiscountsTab from={from} to={to} /> : loading && !data ? (
        <div className="flex items-center justify-center gap-3 py-24 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>
      ) : !data ? null : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {tiles.map(({ label, value, sub, icon: Icon, color, bg }) => (
              <Link key={label} href={tileHref[label]} className="block bg-white rounded-2xl border border-[#E4E5EF] p-5 shadow-sm hover:border-[#9090A8] hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ background: bg }}>
                  <Icon size={18} style={{ color }} />
                </div>
                <p className="text-2xl font-black font-syne text-[#0F0F1A] leading-none">{value}</p>
                <p className="text-[#9090A8] text-xs font-semibold uppercase tracking-wider mt-1.5">{label}</p>
                <p className="text-[#9090A8] text-xs mt-0.5">{sub}</p>
              </Link>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-6 shadow-sm">
            <h3 className="font-bold font-syne text-[#0F0F1A] text-lg mb-1">Loss vs Recovered by Month</h3>
            <p className="text-xs text-[#9090A8] mb-4">By incident month. The gap between the bars is what the month cost the business. Click a month to see its records.</p>
            {data.monthly.length === 0 ? (
              <p className="text-sm text-[#9090A8] py-10 text-center">No losses in this period.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}
                    style={{ cursor: "pointer" }}
                    onClick={(e) => {
                      const month = (e?.activePayload?.[0]?.payload as { month?: string } | undefined)?.month;
                      if (month) router.push(reg(monthRange(month)));
                    }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E5EF" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#9090A8" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#9090A8" }} axisLine={false} tickLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}K` : `₹${v}`)} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E4E5EF", fontSize: 12 }}
                      formatter={(v: number, name: string) => [rupees(v), name === "cost" ? "Loss" : "Recovered"]} />
                    <Legend formatter={(v) => (v === "cost" ? "Loss" : "Recovered")} wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="cost" fill="#E8540A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="recovered" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
              <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">By Type</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["Type", "Records", "Loss", "Recovered", "Net Loss"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {data.byType.map((r) => (
                      <tr key={r.type} className={rowCls} onClick={() => router.push(reg({ type: r.type }))}>
                        <td className={td + " font-semibold text-[#0F0F1A]"}>
                          {typeLabel(r.type)}
                        </td>
                        <td className={td + " text-[#4A4A6A]"}>{r.count}</td>
                        <td className={td + " text-[#0F0F1A]"}>{rupees(r.cost)}</td>
                        <td className={td + " text-[#065F46]"}>{rupees(r.recovered)}</td>
                        <td className={td + " font-semibold text-[#B91C1C]"}>{rupees(r.netLoss)}</td>
                      </tr>
                    ))}
                    {data.byType.length === 0 && <tr><td colSpan={5} className="text-center text-sm text-[#9090A8] py-6">No data</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold font-syne text-[#0F0F1A]">Unrecovered Amounts by Age</h3>
                <Link href="/admin/losses/recovery" className="text-xs font-semibold text-[#E8540A] flex items-center gap-1">Recovery Queue <ArrowRight size={12} /></Link>
              </div>
              {data.ageing.map((a) => (
                <Link key={a.bucket} href={`/admin/losses/recovery?age=${a.bucket}`} className="block rounded-lg -mx-2 px-2 py-1 hover:bg-[#FFF3ED] transition-colors">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-[#4A4A6A]">{a.bucket} days <span className="text-[#9090A8]">· {a.count} record{a.count === 1 ? "" : "s"}</span></span>
                    <span className="font-semibold text-[#0F0F1A]">{rupees(a.outstanding)}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#F1F2F7] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(a.outstanding / ageMax) * 100}%`, background: a.bucket === "60+" ? "#B91C1C" : a.bucket === "31-60" ? "#F59E0B" : "#E8540A" }} />
                  </div>
                </Link>
              ))}
              <p className="text-xs text-[#9090A8]">Counted from the incident date. Older than 60 days is the hardest to recover.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
              <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">Top 10 Vehicles by Net Loss</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["Vehicle", "Records", "Loss", "Net Loss"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {data.byCar.map((c) => (
                      <tr key={c._id} className={rowCls}
                        onClick={() => router.push(reg(c.vehicleType === "tempo" ? { tempoId: c.tempoId ?? "" } : { carId: c.carId ?? "" }))}>
                        <td className={td}>
                          <span className="font-semibold text-[#0F0F1A]">{c.name ?? "—"}</span>
                          <p className="text-xs text-[#9090A8]">{c.registrationNo}{c.vehicleType === "tempo" ? " · Tempo" : ""}</p>
                        </td>
                        <td className={td + " text-[#4A4A6A]"}>{c.count}</td>
                        <td className={td + " text-[#0F0F1A]"}>{rupees(c.cost)}</td>
                        <td className={td + " font-semibold text-[#B91C1C]"}>{rupees(c.netLoss)}</td>
                      </tr>
                    ))}
                    {data.byCar.length === 0 && <tr><td colSpan={4} className="text-center text-sm text-[#9090A8] py-6">No data</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
              <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">Top 10 Customers by Amount Owed</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["Customer", "Records", "Owed"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {data.topCustomers.map((c) => (
                      <tr key={c._id} className={rowCls} onClick={() => router.push(reg({ userId: c._id }))}>
                        <td className={td}>
                          <span className="font-semibold text-[#0F0F1A]">{c.name ?? "—"}</span>
                          {c.isBlocked && <span className="ml-1.5 text-[10px] font-bold text-[#B91C1C]">BLOCKED</span>}
                          <p className="text-xs text-[#9090A8]">{c.mobile}</p>
                        </td>
                        <td className={td + " text-[#4A4A6A]"}>{c.count}</td>
                        <td className={td + " font-semibold text-[#E8540A]"}>{rupees(c.outstanding)}</td>
                      </tr>
                    ))}
                    {data.topCustomers.length === 0 && <tr><td colSpan={3} className="text-center text-sm text-[#9090A8] py-6">No customer owes anything</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {data.byCity.length > 1 && (
            <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
              <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">By City</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["City", "Records", "Loss", "Net Loss"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {data.byCity.map((c) => (
                      <tr key={c.cityId ?? c.name} className={c.cityId ? rowCls : "border-b border-[#E4E5EF]"}
                        onClick={() => { if (c.cityId) router.push(reg({ cityId: c.cityId })); }}>
                        <td className={td + " font-semibold text-[#0F0F1A]"}>{c.name}</td>
                        <td className={td + " text-[#4A4A6A]"}>{c.count}</td>
                        <td className={td + " text-[#0F0F1A]"}>{rupees(c.cost)}</td>
                        <td className={td + " font-semibold text-[#B91C1C]"}>{rupees(c.netLoss)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
