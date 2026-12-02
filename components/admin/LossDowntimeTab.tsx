"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Timer, CarFront, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { rupees, fmtDate } from "@/lib/losses";

interface DowntimeData {
  totals: { days: number; lostIncome: number; carsOffRoadNow: number };
  byCar: { vehicleType?: "car" | "tempo"; car: { _id: string; name: string; registrationNo: string }; days: number; lostIncome: number; periods: number }[];
  entries: {
    _id: string; vehicleType?: "car" | "tempo"; car: { _id: string; name: string; registrationNo: string }; from: string; to: string | null; plannedTo: string | null;
    ongoing: boolean; reason: string; days: number; ratePerDay: number; basis: "car" | "vehicle" | "fleet"; lostIncome: number;
  }[];
  method: string;
}

const duration = (days: number) => {
  const hours = Math.round(days * 24);
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  if (d === 0) return `${h} h`;
  return h === 0 ? `${d} d` : `${d} d ${h} h`;
};

const th = "px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap";
const td = "px-4 py-3 text-sm whitespace-nowrap";

// Income lost while cars were off the road. Not part of the loss totals on
// the Overview tab: it's money not earned, not money spent.
export default function LossDowntimeTab({ from, to }: { from: string; to: string }) {
  const router = useRouter();
  const [data, setData] = useState<DowntimeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const p: Record<string, string> = {};
    if (from) p.from = from;
    if (to) p.to = to;
    lossesApi.downtime(p)
      .then(({ data }) => setData(data.data))
      .catch(() => toast.error("Failed to load downtime"))
      .finally(() => setLoading(false));
  }, [from, to]);

  if (loading && !data) {
    return <div className="flex items-center justify-center gap-3 py-24 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>;
  }
  if (!data) return null;

  const tiles = [
    { label: "Income Lost", value: rupees(data.totals.lostIncome), icon: Wallet, color: "#B91C1C", bg: "#FEE2E2" },
    { label: "Car-days Off the Road", value: String(data.totals.days), icon: Timer, color: "#B45309", bg: "#FEF3C7" },
    { label: "Off the Road Now", value: String(data.totals.carsOffRoadNow), icon: CarFront, color: "#1E40AF", bg: "#DBEAFE" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {tiles.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white rounded-2xl border border-[#E4E5EF] p-5 shadow-sm">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ background: bg }}><Icon size={18} style={{ color }} /></div>
            <p className="text-2xl font-black font-syne text-[#0F0F1A] leading-none">{value}</p>
            <p className="text-[#9090A8] text-xs font-semibold uppercase tracking-wider mt-1.5">{label}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-[#9090A8]">{data.method} Downtime is logged from the day this feature went live; earlier periods aren&apos;t known.</p>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
        <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">By Vehicle</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["Vehicle", "Periods", "Duration", "Income Lost"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {data.byCar.map((c) => (
                <tr key={`${c.vehicleType}-${c.car._id}`} onClick={() => router.push(c.vehicleType === "tempo" ? "/admin/tempo-admin" : `/admin/cars/${c.car._id}/maintenance`)} title={c.vehicleType === "tempo" ? "Open Tempo Admin" : "Open this car's maintenance log"}
                  className="border-b border-[#E4E5EF] cursor-pointer hover:bg-[#FFF3ED] transition-colors">
                  <td className={td}><p className="font-semibold text-[#0F0F1A]">{c.car.name}</p><p className="text-xs text-[#9090A8]">{c.car.registrationNo}{c.vehicleType === "tempo" ? " · Tempo" : ""}</p></td>
                  <td className={td + " text-[#4A4A6A]"}>{c.periods}</td>
                  <td className={td + " text-[#4A4A6A]"}>{duration(c.days)}</td>
                  <td className={td + " font-semibold text-[#B91C1C]"}>{rupees(c.lostIncome)}</td>
                </tr>
              ))}
              {data.byCar.length === 0 && <tr><td colSpan={4} className="text-center text-sm text-[#9090A8] py-6">No car was off the road in this period</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {data.entries.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
          <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">Periods</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["Vehicle", "From", "To", "Reason", "Duration", "Per Day", "Income Lost"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e._id} onClick={() => router.push(e.vehicleType === "tempo" ? "/admin/tempo-admin" : `/admin/cars/${e.car._id}/maintenance`)} title={e.vehicleType === "tempo" ? "Open Tempo Admin" : "Open this car's maintenance log"}
                    className="border-b border-[#E4E5EF] cursor-pointer hover:bg-[#FFF3ED] transition-colors">
                    <td className={td}><p className="text-[#0F0F1A]">{e.car.name}</p><p className="text-xs text-[#9090A8]">{e.car.registrationNo}{e.vehicleType === "tempo" ? " · Tempo" : ""}</p></td>
                    <td className={td + " text-xs text-[#4A4A6A]"}>{fmtDate(e.from)}</td>
                    <td className={td + " text-xs"}>
                      {e.ongoing ? <span className="font-bold text-[#B45309]">Still off{e.plannedTo ? ` · back ${fmtDate(e.plannedTo)}` : ""}</span> : <span className="text-[#4A4A6A]">{fmtDate(e.to ?? undefined)}</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#4A4A6A] max-w-[220px] truncate" title={e.reason}>{e.reason || "—"}</td>
                    <td className={td + " text-[#4A4A6A]"}>{duration(e.days)}</td>
                    <td className={td + " text-[#4A4A6A]"}>{rupees(e.ratePerDay)}{e.basis === "fleet" && <span className="text-[10px] text-[#9090A8]"> fleet avg</span>}</td>
                    <td className={td + " font-semibold text-[#B91C1C]"}>{rupees(e.lostIncome)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
