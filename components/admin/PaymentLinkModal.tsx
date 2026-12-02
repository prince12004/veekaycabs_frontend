"use client";

import { useEffect, useState } from "react";
import { X, Loader2, Copy, CheckCircle, MessageCircle, Search, Link as LinkIcon } from "lucide-react";
import toast from "react-hot-toast";
import { paymentLinksApi } from "@/lib/api";
import { PaymentLinkRow, rupees } from "@/lib/losses";

const inputCls = "w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none bg-white";
const labelCls = "block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5";
const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const TARGET_TEXT: Record<string, string> = {
  booking: "Payment is added to the booking; its balance and losses update automatically.",
  tempo_booking: "Payment is added to the Tempo booking; its balance and losses update automatically.",
  loss: "Payment is recorded as a recovery on this loss.",
  none: "Not tied to a booking or loss — it's just collected.",
};

interface Prefill {
  target: string; bookingId?: string; tempoBookingId?: string; lossRecordId?: string;
  customerName: string; customerMobile: string; customerEmail: string; amount: number; label: string;
}

// Creates a Razorpay payment link. Opened with a `lossRecordId` it works out
// what the link settles and the amount; otherwise a booking ID can be looked
// up, or the customer typed in.
// `bookingCode` pre-selects a car or Tempo booking (e.g. from its closing bill).
export default function PaymentLinkModal({ lossRecordId, bookingCode: presetCode, onClose, onCreated }: {
  lossRecordId?: string; bookingCode?: string; onClose: () => void; onCreated?: (link: PaymentLinkRow) => void;
}) {
  const [loading, setLoading] = useState(!!lossRecordId);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Prefill | null>(null);
  const [bookingCode, setBookingCode] = useState(presetCode ?? "");
  const [form, setForm] = useState({ customerName: "", customerMobile: "", customerEmail: "", amount: "", purpose: "", expiresInDays: "7" });
  const [created, setCreated] = useState<PaymentLinkRow | null>(null);
  const [copied, setCopied] = useState(false);

  const apply = (p: Prefill) => {
    setTarget(p);
    setForm((f) => ({
      ...f,
      customerName: p.customerName || f.customerName,
      customerMobile: p.customerMobile || f.customerMobile,
      customerEmail: p.customerEmail || f.customerEmail,
      amount: p.amount ? String(p.amount) : f.amount,
      purpose: p.label ? `Payment for ${p.label}` : f.purpose,
    }));
  };

  useEffect(() => {
    if (!lossRecordId) return;
    paymentLinksApi.prefill({ lossRecordId })
      .then(({ data }) => apply(data.data))
      .catch((err) => { toast.error(errMsg(err, "Can't create a link for this loss")); onClose(); })
      .finally(() => setLoading(false));
  }, [lossRecordId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (presetCode && !lossRecordId) lookup();
  }, [presetCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const lookup = async () => {
    if (!bookingCode.trim()) return;
    setLoading(true);
    try {
      const { data } = await paymentLinksApi.prefill({ bookingCode: bookingCode.trim() });
      apply(data.data);
    } catch (err) {
      toast.error(errMsg(err, "Booking not found"));
    } finally {
      setLoading(false);
    }
  };

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await paymentLinksApi.create({
        ...form,
        amount: Number(form.amount),
        expiresInDays: Number(form.expiresInDays),
        // From a loss, the server decides what the link settles; otherwise the looked-up booking (if any).
        lossRecordId: lossRecordId || undefined,
        bookingId: lossRecordId ? undefined : target?.bookingId,
        tempoBookingId: lossRecordId ? undefined : target?.tempoBookingId,
      });
      setCreated(data.data);
      onCreated?.(data.data);
      toast.success("Payment link created — Razorpay has also sent it by SMS");
    } catch (err) {
      toast.error(errMsg(err, "Failed to create payment link"));
    } finally {
      setSaving(false);
    }
  };

  const copy = () => {
    if (!created?.link) return;
    navigator.clipboard.writeText(created.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  const waHref = created?.link && created.customerMobile
    ? `https://wa.me/${created.customerMobile.replace(/\D/g, "")}?text=${encodeURIComponent(
      `Hello ${created.customerName || ""}, please pay ${rupees(created.amount)} to Veekay Cabs for ${created.purpose.replace(/^Payment for /, "")}: ${created.link}`)}`
    : null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="p-5 border-b border-[#E4E5EF] flex items-center justify-between shrink-0">
          <h2 className="font-bold text-[#0F0F1A] flex items-center gap-2"><LinkIcon size={16} className="text-[#E8540A]" /> {created ? "Payment Link Ready" : "Create Payment Link"}</h2>
          <button onClick={onClose} className="text-[#9090A8] hover:text-[#EF4444]"><X size={18} /></button>
        </div>

        {created ? (
          <div className="p-5 space-y-4">
            <div className="bg-[#F8F9FC] rounded-xl p-4">
              <p className="text-xs text-[#9090A8]">{created.customerName} · {created.customerMobile}</p>
              <p className="text-2xl font-black text-[#0F0F1A] font-syne mt-1">{rupees(created.amount)}</p>
              <p className="text-sm text-[#4A4A6A] mt-1">{created.purpose}</p>
              <p className="font-mono text-xs text-[#1E40AF] mt-3 break-all">{created.link}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={copy} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[#E4E5EF] text-sm font-semibold text-[#4A4A6A]">
                {copied ? <CheckCircle size={14} className="text-[#10B981]" /> : <Copy size={14} />} {copied ? "Copied" : "Copy Link"}
              </button>
              {waHref && (
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#25D366] text-white text-sm font-bold">
                  <MessageCircle size={14} /> Share on WhatsApp
                </a>
              )}
            </div>
            <p className="text-xs text-[#9090A8]">When the customer pays, it&apos;s recorded automatically. {TARGET_TEXT[created.target]}</p>
          </div>
        ) : loading && lossRecordId ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[#9090A8]"><Loader2 size={18} className="animate-spin" /> Preparing…</div>
        ) : (
          <form onSubmit={submit} className="p-5 space-y-4 overflow-y-auto">
            {!lossRecordId && (
              <div>
                <label className={labelCls}>Booking ID (optional)</label>
                <div className="flex gap-2">
                  <input value={bookingCode} onChange={(e) => setBookingCode(e.target.value)} className={inputCls} placeholder="e.g. VK123456 or TT123456"
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookup(); } }} />
                  <button type="button" onClick={lookup} disabled={loading || !bookingCode.trim()}
                    className="px-3 rounded-xl border border-[#E4E5EF] text-[#4A4A6A] disabled:opacity-50">
                    {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                  </button>
                </div>
              </div>
            )}
            {target && target.target !== "none" && (
              <p className="text-xs text-[#065F46] bg-[#D1FAE5] rounded-lg px-3 py-2">{TARGET_TEXT[target.target]}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className={labelCls}>Customer Name</label><input value={form.customerName} onChange={set("customerName")} className={inputCls} /></div>
              <div><label className={labelCls}>Mobile *</label><input value={form.customerMobile} onChange={set("customerMobile")} required className={inputCls} placeholder="10-digit mobile" /></div>
              <div><label className={labelCls}>Amount (₹) *</label><input type="number" min={1} value={form.amount} onChange={set("amount")} required className={inputCls} /></div>
              <div><label className={labelCls}>Valid For</label>
                <select value={form.expiresInDays} onChange={set("expiresInDays")} className={inputCls}>
                  {["1", "3", "7", "15", "30"].map((d) => <option key={d} value={d}>{d} day{d === "1" ? "" : "s"}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2"><label className={labelCls}>Email (optional — Razorpay emails the link too)</label><input type="email" value={form.customerEmail} onChange={set("customerEmail")} className={inputCls} /></div>
              <div className="sm:col-span-2"><label className={labelCls}>What it&apos;s for *</label><input value={form.purpose} onChange={set("purpose")} required maxLength={200} className={inputCls} placeholder="e.g. Balance payment for booking VK123" /></div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-[#E4E5EF] text-sm font-semibold text-[#4A4A6A]">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#E8540A] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-2">
                {saving && <Loader2 size={14} className="animate-spin" />} Create Link
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
