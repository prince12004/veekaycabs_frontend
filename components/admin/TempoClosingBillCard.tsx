"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2, X, CheckCircle, Link as LinkIcon, Printer, Send } from "lucide-react";
import toast from "react-hot-toast";
import { adminTempoBookingsAPI, settingsApi } from "@/lib/api";
import { downloadClosingBillPdf, generateClosingBillBlob } from "@/lib/closingBillPdf";
import type { ClosingBillData } from "@/components/admin/ClosingBillDocument";
import { canAdd, canEdit } from "@/lib/adminPermissions";
import PaymentLinkModal from "@/components/admin/PaymentLinkModal";
import { rupees, fmtDate } from "@/lib/losses";

export interface TempoClosingBill {
  startingMeter?: number; closingMeter?: number; totalKms?: number; kmsLimit?: number; extraKms?: number; extraKmRate?: number; extraKmCharges?: number;
  actualReturnTime?: string; lateHours?: number; lateHourRate?: number; lateCharges?: number;
  tripFare?: number; tollCharges?: number; parkingCharges?: number; allStateChallan?: number; overspeedingFine?: number;
  fuelCharges?: number; damageCharges?: number; cleaningCharges?: number; discountAmount?: number;
  totalCharges?: number; advancePaid?: number; settlementAmount?: number; notes?: string; closedAt?: string;
  closedBy?: { name?: string }; refundPaid?: boolean; refundPaidAt?: string; billSentAt?: string;
}
export interface TempoBookingForBill {
  _id: string; bookingId: string; status: string; endTime: string; startTime?: string; totalDays?: number;
  totalAmount: number; securityDeposit?: number; amountPaid?: number;
  userId?: { name?: string; mobile?: string; email?: string };
  tempoId?: { name?: string; registrationNo?: string; seats?: number; pricePerKm?: number; pricePerDay?: number };
  closingBill?: TempoClosingBill;
}

const inputCls = "w-full border border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#7C3AED]";
const labelCls = "block text-xs font-semibold text-[#4A4A6A] mb-1.5";

// datetime-local value in India time
const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600e3);
  return d.toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : "");

const CHARGE_FIELDS: [keyof TempoClosingBill, string][] = [
  ["tollCharges", "Toll"], ["parkingCharges", "Parking"], ["fuelCharges", "Fuel"], ["cleaningCharges", "Cleaning"],
  ["allStateChallan", "Challans"], ["overspeedingFine", "Overspeeding Fine"], ["damageCharges", "Damage"],
];

// Closing bill for a Tempo Traveller booking: summary, close / recalculate,
// refund-paid, and a payment link for any balance due.
export default function TempoClosingBillCard({ booking, onUpdated }: { booking: TempoBookingForBill; onUpdated: (b: TempoBookingForBill) => void }) {
  const bill = booking.closingBill;
  const closed = !!bill?.closedAt;
  const editable = canEdit("tempoAdmin");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [company, setCompany] = useState<Record<string, string> | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<string | undefined>(bill?.billSentAt);
  useEffect(() => {
    if (!closed) return;
    settingsApi.get().then(({ data }) => setCompany(data.data || null)).catch(() => setCompany(null));
  }, [closed]);
  useEffect(() => { setSentAt(bill?.billSentAt); }, [bill?.billSentAt]);

  // The same Final Settlement Bill PDF the car bookings use.
  const buildBill = (): ClosingBillData => {
    const b = bill!;
    return {
      bookingId: booking.bookingId,
      billNo: `BILL-${booking.bookingId.replace(/\W/g, "").slice(-8).toUpperCase()}`,
      billDate: b.closedAt || new Date().toISOString(),
      customer: { name: booking.userId?.name || "—", mobile: booking.userId?.mobile || "—", email: booking.userId?.email || "—" },
      car: {
        name: booking.tempoId?.name || "Tempo Traveller",
        regNo: booking.tempoId?.registrationNo || "—",
        type: "Tempo Traveller",
        fuel: booking.tempoId?.seats ? `${booking.tempoId.seats} seats` : "—",
      },
      start: booking.startTime || "",
      end: booking.endTime,
      nights: booking.totalDays || 1,
      meter: {
        startingMeter: b.startingMeter || 0, closingMeter: b.closingMeter || 0, totalKms: b.totalKms || 0,
        kmsLimit: b.kmsLimit || 0, extraKms: b.extraKms || 0, extraKmRate: b.extraKmRate || 0, extraKmCharge: b.extraKmCharges || 0,
      },
      lateReturn: { actualReturnTime: b.actualReturnTime || "", lateHours: b.lateHours || 0, lateHourRate: b.lateHourRate || 0, lateCharges: b.lateCharges || 0 },
      charges: {
        bookingFare: b.tripFare || 0, gst: 0, discount: 0,
        closingDiscountType: "fixed", closingDiscountValue: b.discountAmount || 0, closingDiscountAmount: b.discountAmount || 0,
        doorstepCharge: 0, pickupCharges: 0, dropCharges: 0,
        fastagStateTax: b.tollCharges || 0, parkingCharges: b.parkingCharges || 0,
        allStateChallan: b.allStateChallan || 0, overspeedingFine: b.overspeedingFine || 0,
        fuelCharges: b.fuelCharges || 0, damageCharges: b.damageCharges || 0, washingCharges: b.cleaningCharges || 0,
        totalCharges: b.totalCharges || 0,
      },
      settlement: { advancePaid: b.advancePaid || 0, settlementAmount: b.settlementAmount || 0 },
      notes: b.notes || "",
      company: {
        companyName: company?.companyName || "Veekay Cabs",
        tagline: company?.tagline,
        gstNumber: company?.gstNumber,
        phone1: company?.phone1 || "+91 99999 26867",
        phone2: company?.phone2,
        email: company?.email || "sales@veekaycabs.com",
        website: company?.website || "https://veekaycabs.com",
        addressDelhi: company?.addressDelhi || "A 13, 1st Floor, Ganesh Nagar, New Delhi 110092",
      },
    };
  };

  const download = async () => {
    setDownloading(true);
    try { await downloadClosingBillPdf(buildBill()); toast.success("Final bill PDF downloaded"); }
    catch { toast.error("Failed to generate the bill PDF"); } finally { setDownloading(false); }
  };
  const sendWhatsApp = async () => {
    setSending(true);
    try {
      const blob = await generateClosingBillBlob(buildBill());
      const { data } = await adminTempoBookingsAPI.sendClosingBillWhatsApp(booking._id, blob);
      setSentAt(data.data?.billSentAt || new Date().toISOString());
      toast.success("Bill sent on WhatsApp");
    } catch (err) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to send the bill");
    } finally { setSending(false); }
  };
  const str = (v?: number) => (v !== undefined && v !== null ? String(v) : "");
  const [form, setForm] = useState<Record<string, string>>({});

  const openForm = () => {
    setForm({
      startingMeter: str(bill?.startingMeter), closingMeter: str(bill?.closingMeter),
      kmsLimit: str(bill?.kmsLimit), extraKmRate: str(bill?.extraKmRate ?? booking.tempoId?.pricePerKm),
      actualReturnTime: toLocalInput(bill?.actualReturnTime ?? booking.endTime),
      lateHourRate: str(bill?.lateHourRate ?? Math.round((booking.tempoId?.pricePerDay || 0) / 24)),
      tripFare: str(bill?.tripFare ?? Math.max(0, (booking.totalAmount || 0) - (booking.securityDeposit || 0))),
      ...Object.fromEntries(CHARGE_FIELDS.map(([k]) => [k, str(bill?.[k] as number | undefined)])),
      discountAmount: str(bill?.discountAmount), notes: bill?.notes ?? "",
    });
    setOpen(true);
  };
  const set = (k: string) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await adminTempoBookingsAPI.close(booking._id, { ...form, actualReturnTime: fromLocalInput(form.actualReturnTime) });
      toast.success(closed ? "Closing bill recalculated" : "Booking closed");
      setOpen(false);
      onUpdated(data.data);
    } catch (err) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to close booking");
    } finally {
      setSaving(false);
    }
  };

  const markRefund = async () => {
    try {
      const { data } = await adminTempoBookingsAPI.markRefundPaid(booking._id);
      toast.success("Refund marked paid");
      onUpdated({ ...booking, closingBill: data.data.closingBill });
    } catch { toast.error("Failed to update"); }
  };

  const settlement = bill?.settlementAmount ?? 0;
  const lines: [string, number | undefined][] = bill ? [
    ["Trip fare", bill.tripFare],
    [`Extra km (${bill.extraKms ?? 0} × ${rupees(bill.extraKmRate)})`, bill.extraKmCharges],
    [`Late return (${bill.lateHours ?? 0} h × ${rupees(bill.lateHourRate)})`, bill.lateCharges],
    ...CHARGE_FIELDS.map(([k, l]) => [l, bill[k] as number | undefined] as [string, number | undefined]),
  ] : [];

  return (
    <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-[#0F0F1A] text-sm uppercase tracking-wider flex items-center gap-2"><FileText size={14} /> Closing Bill</h2>
        {editable && booking.status !== "cancelled" && (
          <button onClick={openForm} className="text-xs font-bold text-[#7C3AED]">{closed ? "Recalculate" : "Close & Bill"}</button>
        )}
      </div>

      {!closed ? (
        <p className="text-sm text-[#9090A8]">Not closed yet. Close the booking when the Tempo is back to settle km, tolls, challans and damage.</p>
      ) : (
        <div className="space-y-2 text-sm">
          {lines.filter(([, v]) => (v || 0) > 0).map(([l, v]) => (
            <div key={l} className="flex justify-between text-[#4A4A6A]"><span>{l}</span><span>{rupees(v)}</span></div>
          ))}
          {(bill!.discountAmount || 0) > 0 && <div className="flex justify-between text-[#065F46]"><span>Discount</span><span>− {rupees(bill!.discountAmount)}</span></div>}
          <div className="flex justify-between font-bold text-[#0F0F1A] border-t border-[#E4E5EF] pt-2"><span>Total</span><span>{rupees(bill!.totalCharges)}</span></div>
          <div className="flex justify-between text-[#4A4A6A]"><span>Paid so far</span><span>{rupees(bill!.advancePaid)}</span></div>
          <div className={`flex justify-between font-black rounded-xl px-3 py-2 ${settlement > 0 ? "bg-[#FFF3ED] text-[#E8540A]" : "bg-[#D1FAE5] text-[#065F46]"}`}>
            <span>{settlement === 0 ? "Fully settled" : settlement > 0 ? "Customer owes" : bill!.refundPaid ? "Refunded" : "Refund due"}</span>
            <span>{rupees(Math.abs(settlement))}</span>
          </div>
          <p className="text-[10px] text-[#9090A8]">Closed {fmtDate(bill!.closedAt)}{bill!.closedBy?.name ? ` by ${bill!.closedBy.name}` : ""}{bill!.totalKms ? ` · ${bill!.totalKms} km` : ""}</p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button onClick={download} disabled={downloading}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl border border-[#E4E5EF] text-xs font-bold text-[#4A4A6A] disabled:opacity-60">
              {downloading ? <Loader2 size={12} className="animate-spin" /> : <Printer size={12} />} Download PDF
            </button>
            {editable && (
              <button onClick={sendWhatsApp} disabled={sending}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#128C7E] text-white text-xs font-bold disabled:opacity-60">
                {sending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} {sentAt ? "Resend on WhatsApp" : "Send on WhatsApp"}
              </button>
            )}
          </div>
          {sentAt && <p className="text-[10px] text-[#9090A8]">Bill sent on WhatsApp {fmtDate(sentAt)}</p>}
          {settlement > 0 && (canAdd("paymentLinks") || canEdit("lossManagement")) && (
            <button onClick={() => setLinkOpen(true)} className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#1E40AF] text-white text-xs font-bold">
              <LinkIcon size={12} /> Send Payment Link
            </button>
          )}
          {settlement < 0 && !bill!.refundPaid && editable && (
            <button onClick={markRefund} className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#EDE9FE] text-[#7C3AED] text-xs font-bold">
              <CheckCircle size={12} /> Mark Refund Paid
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-[#E4E5EF] flex items-center justify-between shrink-0">
              <h2 className="font-bold text-[#0F0F1A]">{closed ? "Recalculate Closing Bill" : "Close Booking & Generate Bill"} · #{booking.bookingId}</h2>
              <button onClick={() => setOpen(false)} className="text-[#9090A8] hover:text-[#EF4444]"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div><label className={labelCls}>Starting Meter (km)</label><input type="number" min={0} value={form.startingMeter} onChange={set("startingMeter")} className={inputCls} /></div>
                <div><label className={labelCls}>Closing Meter (km)</label><input type="number" min={0} value={form.closingMeter} onChange={set("closingMeter")} className={inputCls} /></div>
                <div><label className={labelCls}>Km Included (0 = no limit)</label><input type="number" min={0} value={form.kmsLimit} onChange={set("kmsLimit")} className={inputCls} /></div>
                <div><label className={labelCls}>Extra Km Rate (₹)</label><input type="number" min={0} value={form.extraKmRate} onChange={set("extraKmRate")} className={inputCls} /></div>
                <div className="col-span-2 sm:col-span-1"><label className={labelCls}>Actual Return</label><input type="datetime-local" value={form.actualReturnTime} onChange={set("actualReturnTime")} className={inputCls} /></div>
                <div><label className={labelCls}>Late Rate / Hour (₹)</label><input type="number" min={0} value={form.lateHourRate} onChange={set("lateHourRate")} className={inputCls} /></div>
                <div><label className={labelCls}>Trip Fare (₹, excl. deposit)</label><input type="number" min={0} value={form.tripFare} onChange={set("tripFare")} className={inputCls} /></div>
                {CHARGE_FIELDS.map(([k, l]) => (
                  <div key={k}><label className={labelCls}>{l} (₹)</label><input type="number" min={0} value={form[k] ?? ""} onChange={set(k)} className={inputCls} /></div>
                ))}
                <div><label className={labelCls}>Discount (₹)</label><input type="number" min={0} value={form.discountAmount} onChange={set("discountAmount")} className={inputCls} /></div>
              </div>
              <div><label className={labelCls}>Notes</label><textarea value={form.notes} onChange={set("notes")} rows={2} className={inputCls + " resize-none"} /></div>
              <p className="text-xs text-[#9090A8]">
                Paid so far: {rupees(booking.amountPaid)}. Damage, challan and overspeeding amounts are added to the Loss Register automatically.
              </p>
            </div>
            <div className="p-5 border-t border-[#E4E5EF] flex justify-end gap-2 shrink-0">
              <button onClick={() => setOpen(false)} className="px-4 py-2.5 rounded-xl border border-[#E4E5EF] text-sm font-semibold text-[#4A4A6A]">Cancel</button>
              <button onClick={save} disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-2">
                {saving && <Loader2 size={14} className="animate-spin" />} {closed ? "Recalculate" : "Close Booking"}
              </button>
            </div>
          </div>
        </div>
      )}

      {linkOpen && <PaymentLinkModal bookingCode={booking.bookingId} onClose={() => setLinkOpen(false)} />}
    </div>
  );
}
