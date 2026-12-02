"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, BadgePercent, Ticket, HandHeart, Percent } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { rupees, fmtDate } from "@/lib/losses";

interface Row { name: string; count: number; amount: number }
interface LeakageData {
  totals: { closing: number; coupon: number; total: number; rentalFare: number; shareOfFare: number };
  closingByStaff: Row[];
  closingBySales: Row[];
  couponByCode: Row[];
  couponBySales: Row[];
  largestClosingDiscounts: {
    _id: string; bookingId: string; bookingFare: number; bookedBy?: string;
    userId?: { name: string; mobile: string }; carId?: { name: string; registrationNo: string };
    closingBill: { discountAmount: number; discountType: string; discountValue: number; closedAt: string; closedBy?: { name?: string }; notes?: string };
  }[];
  monthly: { month: string; closing: number; coupon: number }[];
  cancellations?: { count: number; rental: number; paid: number; refunded: number; kept: number; byReason: Row[] };
}

const th = "px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap";
const td = "px-4 py-3 text-sm whitespace-nowrap";
const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};

function SmallTable({ title, rows, nameHeader, amountHeader = "Discount Given" }: { title: string; rows: Row[]; nameHeader: string; amountHeader?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
      <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{[nameHeader, "Bookings", amountHeader].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-[#E4E5EF]">
                <td className={td + " font-semibold text-[#0F0F1A]"}>{r.name}</td>
                <td className={td + " text-[#4A4A6A]"}>{r.count}</td>
                <td className={td + " font-semibold text-[#E8540A]"}>{rupees(r.amount)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={3} className="text-center text-sm text-[#9090A8] py-6">None in this period</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Revenue given away as discounts — goodwill discounts typed in when a
// booking is closed, and coupon discounts at booking time.
export default function LossDiscountsTab({ from, to }: { from: string; to: string }) {
  const router = useRouter();
  const [data, setData] = useState<LeakageData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const p: Record<string, string> = {};
    if (from) p.from = from;
    if (to) p.to = to;
    lossesApi.leakage(p)
      .then(({ data }) => setData(data.data))
      .catch(() => toast.error("Failed to load discounts"))
      .finally(() => setLoading(false));
  }, [from, to]);

  if (loading && !data) {
    return <div className="flex items-center justify-center gap-3 py-24 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>;
  }
  if (!data) return null;
  const t = data.totals;
  const tiles = [
    { label: "Total Discounts", value: rupees(t.total), icon: BadgePercent, color: "#E8540A", bg: "#FFF3ED" },
    { label: "Goodwill at Closing", value: rupees(t.closing), icon: HandHeart, color: "#B91C1C", bg: "#FEE2E2" },
    { label: "Coupons", value: rupees(t.coupon), icon: Ticket, color: "#7C3AED", bg: "#EDE9FE" },
    { label: "Share of Rental Fare", value: `${t.shareOfFare}%`, icon: Percent, color: "#1E40AF", bg: "#DBEAFE" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white rounded-2xl border border-[#E4E5EF] p-5 shadow-sm">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ background: bg }}><Icon size={18} style={{ color }} /></div>
            <p className="text-2xl font-black font-syne text-[#0F0F1A] leading-none">{value}</p>
            <p className="text-[#9090A8] text-xs font-semibold uppercase tracking-wider mt-1.5">{label}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-[#9090A8]">
        Goodwill discounts are counted by the date the booking was closed; coupons by the date it was booked.
        Who closed a booking is recorded from now on — older closings show as &quot;Not recorded&quot;.
      </p>

      {data.monthly.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E4E5EF] p-6 shadow-sm">
          <h3 className="font-bold font-syne text-[#0F0F1A] text-lg mb-4">Discounts by Month</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E5EF" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#9090A8" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#9090A8" }} axisLine={false} tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}K` : `₹${v}`)} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E4E5EF", fontSize: 12 }}
                  formatter={(v: number, name: string) => [rupees(v), name === "closing" ? "Goodwill at closing" : "Coupons"]} />
                <Legend formatter={(v) => (v === "closing" ? "Goodwill at closing" : "Coupons")} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="closing" stackId="d" fill="#E8540A" />
                <Bar dataKey="coupon" stackId="d" fill="#A78BFA" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SmallTable title="Goodwill Discounts by Who Closed" rows={data.closingByStaff} nameHeader="Closed By" />
        <SmallTable title="Goodwill Discounts by Salesperson" rows={data.closingBySales} nameHeader="Booked By" />
        <SmallTable title="Coupon Discounts by Code" rows={data.couponByCode} nameHeader="Coupon" />
        <SmallTable title="Coupon Discounts by Salesperson" rows={data.couponBySales} nameHeader="Booked By" />
      </div>

      {data.cancellations && (
        <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm p-5 space-y-4">
          <div>
            <h3 className="font-bold font-syne text-[#0F0F1A] text-lg">Cancellations after payment</h3>
            <p className="text-xs text-[#9090A8] mt-0.5">
              Bookings (cars and Tempos) cancelled after the customer had paid something. The rental value is income that
              won&apos;t happen; what was kept is the cancellation fee. Bookings cancelled before any payment aren&apos;t counted.
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "Cancelled Bookings", value: String(data.cancellations.count), color: "#0F0F1A" },
              { label: "Rental Value Lost", value: rupees(data.cancellations.rental), color: "#B91C1C" },
              { label: "Paid by Customers", value: rupees(data.cancellations.paid), color: "#4A4A6A" },
              { label: "Refunded", value: rupees(data.cancellations.refunded), color: "#1E40AF" },
              { label: "Kept as Fee", value: rupees(data.cancellations.kept), color: "#065F46" },
            ].map((t) => (
              <div key={t.label} className="bg-[#F8F9FC] rounded-xl p-3">
                <p className="text-xl font-black font-syne leading-none" style={{ color: t.color }}>{t.value}</p>
                <p className="text-[#9090A8] text-[10px] font-semibold uppercase tracking-wider mt-1">{t.label}</p>
              </div>
            ))}
          </div>
          {data.cancellations.byReason.length > 0 && <SmallTable title="Top reasons" rows={data.cancellations.byReason} nameHeader="Reason" amountHeader="Rental Value" />}
        </div>
      )}

      {data.largestClosingDiscounts.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E4E5EF] shadow-sm overflow-hidden">
          <h3 className="font-bold font-syne text-[#0F0F1A] px-5 pt-5 pb-3">Largest Goodwill Discounts</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="bg-[#F8F9FC] border-y border-[#E4E5EF]">{["Booking", "Customer", "Closed", "Closed By", "Rental Fare", "Discount", "Note"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {data.largestClosingDiscounts.map((b) => (
                  <tr key={b._id} onClick={() => router.push(`/admin/bookings/${b._id}`)}
                    className="border-b border-[#E4E5EF] cursor-pointer hover:bg-[#FFF3ED] transition-colors">
                    <td className={td}><Link href={`/admin/bookings/${b._id}`} className="font-mono text-xs font-bold text-[#1E40AF]">#{b.bookingId}</Link></td>
                    <td className={td}><p className="text-[#0F0F1A]">{b.userId?.name ?? "—"}</p><p className="text-xs text-[#9090A8]">{b.carId?.registrationNo ?? ""}</p></td>
                    <td className={td + " text-xs text-[#4A4A6A]"}>{fmtDate(b.closingBill.closedAt)}</td>
                    <td className={td + " text-[#4A4A6A]"}>{b.closingBill.closedBy?.name ?? "Not recorded"}</td>
                    <td className={td + " text-[#4A4A6A]"}>{rupees(b.bookingFare)}</td>
                    <td className={td + " font-semibold text-[#E8540A]"}>
                      {rupees(b.closingBill.discountAmount)}
                      {b.closingBill.discountType === "percentage" && <span className="text-[10px] text-[#9090A8]"> ({b.closingBill.discountValue}%)</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4A6A] max-w-[220px] truncate" title={b.closingBill.notes}>{b.closingBill.notes || "—"}</td>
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
