"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { lossesApi } from "@/lib/api";
import { canEdit } from "@/lib/adminPermissions";
import { LossRecord, rupees, whatsappReminderLink, whatsappBookedByLink } from "@/lib/losses";

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

type Recipient = "customer" | "booked_by";

// "Send reminder to": the customer, the team member who made the booking
// (Booked By), or both — an admin sends these by hand (scheduled reminders go
// to the customer only). With a template set up the message is sent from the
// server; otherwise each recipient has an "Open WhatsApp" link.
export default function ReminderModal({ record, onClose, onSent }: { record: LossRecord; onClose: () => void; onSent?: () => void }) {
  const [config, setConfig] = useState<{ configured: boolean; staffConfigured: boolean } | null>(null);
  const [toCustomer, setToCustomer] = useState(true);
  // Ticked from the start whenever the Booked By can be messaged: one click reaches both.
  const [toBooked, setToBooked] = useState(() => !!record.bookedBy?.onTeam && !!record.bookedBy?.mobile);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    lossesApi.reminderConfig()
      .then(({ data }) => setConfig({ configured: !!data.data?.configured, staffConfigured: !!data.data?.staffConfigured }))
      .catch(() => setConfig({ configured: false, staffConfigured: false }));
  }, []);

  const editable = canEdit("lossManagement");
  const customerLink = whatsappReminderLink(record);
  const bookedLink = whatsappBookedByLink(record);
  const b = record.bookedBy;
  const bookedReady = !!b && b.onTeam && !!bookedLink;
  const bookedNote = !b ? "This booking has no “Booked By”."
    : !b.onTeam ? `“${b.name}” is not on the team list.`
    : !b.mobile ? "No mobile number saved for this person."
    : "";

  const chosen: Recipient[] = [...(toCustomer && customerLink ? ["customer" as const] : []), ...(toBooked && bookedReady ? ["booked_by" as const] : [])];
  const serverReady = (r: Recipient) => !!config && editable && (r === "customer" ? config.configured : config.staffConfigured);
  const canSend = chosen.length > 0 && chosen.every(serverReady);
  const missingTemplate = chosen.filter((r) => !serverReady(r));

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const { data } = await lossesApi.remind(record._id, chosen);
      const results: { to: Recipient; success: boolean; error?: string }[] = data.results || [];
      const failed = results.filter((x) => !x.success);
      if (failed.length === 0) toast.success(chosen.length === 2 ? "Reminders sent to the customer and Booked By" : chosen[0] === "customer" ? "Reminder sent to the customer" : `Reminder sent to ${b?.name ?? "Booked By"}`);
      else toast(`Sent, but not to everyone: ${failed.map((x) => `${x.to === "booked_by" ? "Booked By" : "Customer"} — ${x.error}`).join("; ")}`, { duration: 7000 });
      onSent?.();
      onClose();
    } catch (err) {
      setError(errMsg(err, "Failed to send the reminder"));
    } finally {
      setSending(false);
    }
  };

  const row = (who: Recipient, checked: boolean, set: (v: boolean) => void, disabled: boolean, title: string, line: string, link: string | null, note?: string) => (
    <label className={`flex items-start gap-3 p-3 rounded-xl border ${disabled ? "bg-[#F8F9FC] border-[#E4E5EF] opacity-70" : checked ? "border-[#25D366] bg-[#F3FCF7]" : "border-[#E4E5EF]"}`}>
      <input type="checkbox" className="mt-1 accent-[#25D366]" checked={checked && !disabled} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-[#0F0F1A]">{title}</span>
        <span className="block text-xs text-[#4A4A6A]">{line}</span>
        {note && <span className="block text-xs text-[#B45309] mt-0.5">{note}</span>}
      </span>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title={`Open WhatsApp with the ${who === "customer" ? "customer" : "Booked By"} message`}
          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#128C7E] hover:underline">
          <WhatsAppIcon size={13} /> Open WhatsApp
        </a>
      )}
    </label>
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="p-5 border-b border-[#E4E5EF] flex items-center justify-between">
          <div>
            <h2 className="font-bold text-[#0F0F1A] flex items-center gap-2"><WhatsAppIcon size={18} className="text-[#25D366]" /> Send reminder to</h2>
            <p className="text-xs text-[#9090A8] mt-0.5">{rupees(record.outstanding)} pending · {record.lossId}</p>
          </div>
          <button onClick={onClose} className="text-[#9090A8] hover:text-[#EF4444]"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3">
          {row("customer", toCustomer, setToCustomer, !customerLink, `Customer — ${record.userId?.name ?? "—"}`,
            record.userId?.mobile || "No mobile number", customerLink, customerLink ? undefined : "No usable mobile number for this customer.")}
          {row("booked_by", toBooked, setToBooked, !bookedReady, `Booked By — ${b?.name ?? "—"}`,
            b?.mobile ? `${b.mobile} · the team member who made this booking` : "The team member who made this booking", bookedReady ? bookedLink : null, bookedNote || undefined)}
          {b && b.onTeam && !b.mobile && (
            <p className="text-xs text-[#9090A8]">Add their number in <Link href="/admin/team" className="text-[#E8540A] font-semibold underline">Team Management</Link> to message them.</p>
          )}

          {chosen.length > 0 && missingTemplate.length > 0 && config && (
            <p className="text-xs text-[#92400E] bg-[#FEF3C7] rounded-lg px-3 py-2">
              {editable
                ? `The ${missingTemplate.map((r) => (r === "customer" ? "customer" : "Booked By")).join(" and ")} message template isn't set up yet, so it can't be sent from here. Use “Open WhatsApp” on that row.`
                : "You can open WhatsApp from each row; sending from here needs edit access."}
            </p>
          )}
          {error && <p className="text-xs text-[#991B1B] bg-[#FEE2E2] rounded-lg px-3 py-2">{error}</p>}
        </div>

        <div className="p-5 pt-0 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2.5 rounded-xl border border-[#E4E5EF] text-sm font-semibold text-[#4A4A6A]">Cancel</button>
          <button onClick={send} disabled={!canSend || sending}
            className="px-5 py-2.5 rounded-xl bg-[#25D366] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-2">
            {sending ? <Loader2 size={14} className="animate-spin" /> : <WhatsAppIcon size={15} />} Send{chosen.length === 2 ? " to both" : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
