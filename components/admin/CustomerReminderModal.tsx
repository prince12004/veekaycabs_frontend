"use client";

import { useEffect, useState } from "react";
import { X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { adminApi, lossesApi } from "@/lib/api";
import { canEdit } from "@/lib/adminPermissions";
import { rupees } from "@/lib/losses";

interface Preview {
  name: string; mobile: string; total: number; count: number; heldCount: number; heldTotal: number; message: string;
  bookedBy: { name: string; onTeam: boolean; mobile: string; total: number; count: number; message: string }[];
}

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const waLink = (mobile: string, text: string) => {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length < 10 || !text) return null;
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`;
};

// One reminder for everything a customer owes: to the customer, the team
// members who made those bookings, or both.
export default function CustomerReminderModal({ userId, onClose, onSent }: { userId: string; onClose: () => void; onSent?: () => void }) {
  const [data, setData] = useState<Preview | null>(null);
  const [config, setConfig] = useState({ configured: false, staffConfigured: false });
  const [toCustomer, setToCustomer] = useState(true);
  const [toBooked, setToBooked] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([adminApi.get(`/api/admin/losses/customers/${userId}/reminder`), lossesApi.reminderConfig()])
      .then(([preview, cfg]) => {
        setData(preview.data.data);
        setConfig({ configured: !!cfg.data.data?.configured, staffConfigured: !!cfg.data.data?.staffConfigured });
      })
      .catch((err) => setError(errMsg(err, "Failed to prepare the reminder")));
  }, [userId]);

  const editable = canEdit("lossManagement");
  const customerLink = data ? waLink(data.mobile, data.message) : null;
  const members = (data?.bookedBy ?? []).filter((m) => m.onTeam && waLink(m.mobile, m.message));
  const sendCustomer = toCustomer && !!customerLink && config.configured;
  const sendTeam = toBooked && members.length > 0 && config.staffConfigured;
  const chosen = [...(sendCustomer ? ["customer"] : []), ...(sendTeam ? ["booked_by"] : [])];

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await adminApi.post(`/api/admin/losses/customers/${userId}/remind`, { recipients: chosen });
      const failed: { name?: string; error?: string }[] = (res.data.results || []).filter((r: { success: boolean }) => !r.success);
      if (failed.length === 0) toast.success("Reminder sent");
      else toast(`Sent, but not to everyone: ${failed.map((f) => `${f.name ?? "Customer"} — ${f.error}`).join("; ")}`, { duration: 7000 });
      onSent?.();
      onClose();
    } catch (err) {
      setError(errMsg(err, "Failed to send the reminder"));
    } finally {
      setSending(false);
    }
  };

  const row = (key: string, checked: boolean, set: (v: boolean) => void, disabled: boolean, title: string, line: string, link: string | null) => (
    <label key={key} className={`flex items-start gap-3 p-3 rounded-xl border ${disabled ? "bg-[#F8F9FC] border-[#E4E5EF] opacity-70" : checked ? "border-[#25D366] bg-[#F3FCF7]" : "border-[#E4E5EF]"}`}>
      <input type="checkbox" className="mt-1 accent-[#25D366]" checked={checked && !disabled} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-[#0F0F1A]">{title}</span>
        <span className="block text-xs text-[#4A4A6A]">{line}</span>
      </span>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#128C7E] hover:underline">
          <WhatsAppIcon size={13} /> Open WhatsApp
        </a>
      )}
    </label>
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-5 border-b border-[#E4E5EF] flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#0F0F1A] flex items-center gap-2"><WhatsAppIcon size={18} className="text-[#25D366]" /> One reminder for all</h2>
            {data && <p className="text-xs text-[#9090A8] mt-0.5">{rupees(data.total)} · {data.count} item{data.count === 1 ? "" : "s"} · {data.name}</p>}
          </div>
          <button onClick={onClose} className="text-[#9090A8] hover:text-[#EF4444]"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3">
          {!data && !error && <div className="flex items-center justify-center gap-2 py-6 text-[#9090A8] text-sm"><Loader2 size={16} className="animate-spin" /> Preparing…</div>}
          {data && (
            <>
              {data.heldCount > 0 && (
                <p className="text-xs text-[#92400E] bg-[#FEF3C7] rounded-lg px-3 py-2">
                  {data.heldCount} challan{data.heldCount === 1 ? "" : "s"} ({rupees(data.heldTotal)}) not included: the customer isn&apos;t confirmed yet.
                </p>
              )}
              {row("customer", toCustomer, setToCustomer, !customerLink, `Customer — ${data.name}`, data.mobile || "No valid mobile number", customerLink)}
              {data.bookedBy.map((m) => {
                const link = m.onTeam ? waLink(m.mobile, m.message) : null;
                return row(m.name, toBooked, setToBooked, !link, `Booked By — ${m.name}`,
                  link ? `${m.mobile} · ${rupees(m.total)}` : m.onTeam ? "No mobile number in Team Management" : "Not on the team list", link);
              })}
              {data.message && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#9090A8] mb-1">Customer message</p>
                  <p className="text-xs text-[#4A4A6A] bg-[#F8F9FC] border border-[#E4E5EF] rounded-lg px-3 py-2 whitespace-pre-line">{data.message}</p>
                </div>
              )}
              {!editable && <p className="text-xs text-[#92400E]">Sending from here needs edit access.</p>}
              {editable && !config.configured && <p className="text-xs text-[#92400E] bg-[#FEF3C7] rounded-lg px-3 py-2">The customer template isn&apos;t set up, so use “Open WhatsApp”.</p>}
            </>
          )}
          {error && <p className="text-xs text-[#991B1B] bg-[#FEE2E2] rounded-lg px-3 py-2">{error}</p>}
        </div>

        <div className="p-5 pt-0 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2.5 rounded-xl border border-[#E4E5EF] text-sm font-semibold text-[#4A4A6A]">Cancel</button>
          <button onClick={send} disabled={!editable || chosen.length === 0 || sending}
            className="px-5 py-2.5 rounded-xl bg-[#25D366] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-2">
            {sending ? <Loader2 size={14} className="animate-spin" /> : <WhatsAppIcon size={15} />} Send
          </button>
        </div>
      </div>
    </div>
  );
}
