"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileSignature, Loader2, Download, Mail, MessageCircle, CheckCircle2, AlertTriangle, X, Eye } from "lucide-react";
import { agreementsApi } from "@/lib/api";
import { canEdit } from "@/lib/adminPermissions";
import SignaturePad, { SignaturePadHandle } from "@/components/admin/SignaturePad";

type Agreement = {
  applicable: boolean; _id?: string; agreementNo?: string; status?: "pending" | "generated" | "sent" | "signed" | "completed"; awaitingApproval?: boolean;
  missingDocuments?: string[]; consentText?: string; pdfHash?: string | null;
  signing?: { signedAt?: string; signerName?: string; otpVerifiedAt?: string; otpSkippedReason?: string; method?: string } | null;
  sent?: { emailAt?: string; emailTo?: string; whatsappLinkAt?: string; approvalLinkAt?: string; approvalLinkBy?: string };
  audit?: { at: string; action: string; by?: string }[];
  customer?: { name: string; email: string; mobile: string; mobileMasked: string; canReceiveOtp: boolean };
};

const BADGE: Record<string, string> = {
  pending: "bg-[#FEF3C7] text-[#92400E]", generated: "bg-[#DBEAFE] text-[#1E40AF]", sent: "bg-[#FEF3C7] text-[#92400E]",
  signed: "bg-[#D1FAE5] text-[#065F46]", completed: "bg-[#D1FAE5] text-[#065F46]",
};
const LABEL: Record<string, string> = { pending: "Pending documents", generated: "Ready to sign", sent: "Awaiting customer approval", signed: "Signed", completed: "Completed" };

// Rental agreement for one booking: shows KYC status, lets staff collect the customer's
// signature (with an OTP to their mobile) at car handover, then share the signed PDF.
export default function AgreementCard({ bookingId, onChange }: { bookingId: string; onChange?: (a: Agreement) => void }) {
  const [a, setA] = useState<Agreement | null>(null);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [consent, setConsent] = useState(false);
  const [skipReason, setSkipReason] = useState("");
  const [padEmpty, setPadEmpty] = useState(true);
  const pad = useRef<SignaturePadHandle>(null);
  const editable = canEdit("allBookings") || canEdit("offlineBooking");

  const load = useCallback(async () => {
    try { const { data } = await agreementsApi.forBooking(bookingId); setA(data.data); onChange?.(data.data); }
    catch { setA({ applicable: false }); }
  }, [bookingId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  // While the customer has the link, check every 20 seconds and tell the team as soon as it is approved.
  const lastStatus = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (lastStatus.current === "sent" && (a?.status === "signed" || a?.status === "completed")) {
      toast.success(`${a.customer?.name || "Customer"} approved the rental agreement`, { duration: 8000 });
    }
    lastStatus.current = a?.status;
    if (a?.status !== "sent") return;
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [a?.status, load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!a || !a.applicable) return null;
  const signed = a.status === "signed" || a.status === "completed";
  const canOtp = a.customer?.canReceiveOtp;

  const openPdf = async (download = false) => {
    setBusy("pdf");
    try {
      const { data } = await agreementsApi.pdf(a._id!);
      const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
      if (download) { const l = document.createElement("a"); l.href = url; l.download = `${a.agreementNo}.pdf`; l.click(); }
      else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { toast.error("Could not open the agreement"); } finally { setBusy(""); }
  };
  const sendOtp = async () => {
    setBusy("otp");
    try { await agreementsApi.sendOtp(a._id!); setOtpSent(true); toast.success(`OTP sent to ${a.customer?.mobileMasked}`); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Could not send OTP"); } finally { setBusy(""); }
  };
  const submit = async () => {
    const signature = pad.current?.toDataUrl();
    if (!signature) return toast.error("Please ask the customer to sign");
    if (!consent) return toast.error("Customer must accept the agreement");
    setBusy("sign");
    try {
      await agreementsApi.sign(a._id!, { signature, consent, ...(canOtp ? { otp } : { skipOtpReason: skipReason }) });
      toast.success("Agreement signed"); setOpen(false); setOtp(""); setConsent(false); setOtpSent(false); await load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Could not save the signature"); } finally { setBusy(""); }
  };
  const sendForApproval = async () => {
    setBusy("approve");
    try {
      const { data } = await agreementsApi.sendForApproval(a._id!);
      const d = data.data as { url: string; message: string; mobile: string; autoSent: boolean };
      try { await navigator.clipboard.writeText(d.url); } catch { /* copying is a convenience only */ }
      if (d.autoSent) toast.success("Approval link sent to the customer on WhatsApp");
      else {
        const digits = String(d.mobile || "").replace(/\D/g, "").slice(-10);
        window.open(`https://wa.me/${digits.length === 10 ? "91" + digits : ""}?text=${encodeURIComponent(d.message)}`, "_blank");
        toast.success("WhatsApp opened. Press Send to share the approval link. The link is also copied.");
      }
      await load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Could not create the approval link"); } finally { setBusy(""); }
  };
  const email = async () => {
    setBusy("email");
    try { const { data } = await agreementsApi.email(a._id!); toast.success(`Sent to ${data.data.to}`); await load(); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Could not send email"); } finally { setBusy(""); }
  };
  const whatsapp = async () => {
    setBusy("wa");
    try {
      const { data } = await agreementsApi.shareLink(a._id!);
      const digits = (a.customer?.mobile || "").replace(/\D/g, "").slice(-10);
      const text = `Hello ${a.customer?.name || ""}, your Veekay Cabs rental agreement (${a.agreementNo}) is signed. Download it here: ${data.data.url}`;
      window.open(`https://wa.me/${digits.length === 10 ? "91" + digits : ""}?text=${encodeURIComponent(text)}`, "_blank");
      await load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Could not create the link"); } finally { setBusy(""); }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] flex items-center justify-center"><FileSignature size={16} className="text-[#4338CA]" /></div>
          <div>
            <p className="font-bold text-[#0F0F1A] text-sm flex items-center gap-2">
              Rental Agreement <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${BADGE[a.status!]}`}>{LABEL[a.status!]}</span>
            </p>
            <p className="text-xs text-[#9090A8]">
              {a.agreementNo}
              {signed && a.signing?.signedAt ? ` · signed ${new Date(a.signing.signedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => openPdf(false)} disabled={!!busy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-[#E4E5EF] hover:bg-[#F8F9FC]">
            {busy === "pdf" ? <Loader2 size={13} className="animate-spin" /> : <Eye size={13} />} {signed ? "View signed" : "Preview"}
          </button>
          {signed && <button onClick={() => openPdf(true)} disabled={!!busy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-[#E4E5EF] hover:bg-[#F8F9FC]"><Download size={13} /> Download</button>}
          {signed && editable && <button onClick={email} disabled={!!busy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-[#E4E5EF] hover:bg-[#F8F9FC]">{busy === "email" ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} {a.sent?.emailAt ? "Email again" : "Email"}</button>}
          {signed && editable && <button onClick={whatsapp} disabled={!!busy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-[#25D366] text-white hover:opacity-90">{busy === "wa" ? <Loader2 size={13} className="animate-spin" /> : <MessageCircle size={13} />} WhatsApp</button>}
          {(a.status === "generated" || a.status === "sent") && editable && canOtp && (
            <button onClick={sendForApproval} disabled={!!busy} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-[#25D366] text-white hover:opacity-90">
              {busy === "approve" ? <Loader2 size={13} className="animate-spin" /> : <MessageCircle size={13} />} {a.status === "sent" ? "Resend approval link" : "Send for approval"}
            </button>
          )}
          {(a.status === "generated" || a.status === "sent") && editable && <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-[#E8540A] text-white hover:opacity-90"><FileSignature size={13} /> Sign at handover</button>}
        </div>
      </div>

      {a.status === "pending" && (
        <div className="px-6 pb-4 -mt-1 flex items-start gap-2 text-xs text-[#92400E]">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>Customer documents missing: <b>{(a.missingDocuments || []).join(", ")}</b>. Add them under the User Docs tab before handover.</span>
        </div>
      )}
      {a.status === "sent" && (
        <p className="px-6 pb-4 -mt-1 text-xs text-[#92400E]">
          Approval link sent{a.sent?.approvalLinkAt ? ` on ${new Date(a.sent.approvalLinkAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}. Waiting for the customer to approve (this page updates by itself). The link works for 7 days.
        </p>
      )}
      {a.status === "generated" && (
        <p className="px-6 pb-4 -mt-1 text-xs text-[#9090A8]">Documents are complete. Ask the customer to review and sign when the car is handed over.</p>
      )}
      {signed && (
        <p className="px-6 pb-4 -mt-1 text-xs text-[#065F46] flex items-center gap-1.5">
          <CheckCircle2 size={13} /> {a.signing?.method === "link_approval" ? "Approved online by" : "Signed by"} {a.signing?.signerName}
          {a.signing?.otpVerifiedAt ? " · mobile OTP verified" : a.signing?.otpSkippedReason ? ` · OTP skipped (${a.signing.otpSkippedReason})` : ""}
          {a.sent?.emailAt ? ` · emailed to ${a.sent.emailTo}` : ""}{a.sent?.whatsappLinkAt ? " · WhatsApp link shared" : ""}
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => !busy && setOpen(false)}>
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E5EF]">
              <p className="font-bold text-[#0F0F1A]">Customer signature</p>
              <button onClick={() => setOpen(false)} disabled={!!busy}><X size={18} /></button>
            </div>
            <div className="p-5 space-y-4">
              <button onClick={() => openPdf(false)} className="w-full text-sm font-semibold text-[#4338CA] bg-[#EEF2FF] rounded-xl py-2.5">1. Customer reads the agreement (opens PDF)</button>

              <div>
                <p className="text-sm font-semibold text-[#0F0F1A] mb-2">2. Verify mobile {canOtp ? `(${a.customer?.mobileMasked})` : ""}</p>
                {canOtp ? (
                  <div className="flex gap-2">
                    <button onClick={sendOtp} disabled={busy === "otp"} className="px-3 py-2 text-xs font-semibold rounded-xl border border-[#E4E5EF] hover:bg-[#F8F9FC] whitespace-nowrap">
                      {busy === "otp" ? "Sending…" : otpSent ? "Resend OTP" : "Send OTP"}
                    </button>
                    <input value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="6-digit OTP"
                      className="flex-1 border border-[#E4E5EF] rounded-xl px-3 py-2 text-sm tracking-widest outline-none focus:border-[#E8540A]" />
                  </div>
                ) : (
                  <div>
                    <p className="text-xs text-[#92400E] mb-1.5">No valid mobile number on this customer, so no OTP can be sent. Write why:</p>
                    <input value={skipReason} onChange={e => setSkipReason(e.target.value)} placeholder="e.g. Customer signed in front of staff, ID checked"
                      className="w-full border border-[#E4E5EF] rounded-xl px-3 py-2 text-sm outline-none focus:border-[#E8540A]" />
                  </div>
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-[#0F0F1A] mb-2">3. Customer signs</p>
                <SignaturePad ref={pad} onChange={setPadEmpty} />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#4A4A6A] cursor-pointer">
                <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#E8540A]" />
                <span>{a.consentText}</span>
              </label>

              <button onClick={submit}
                disabled={busy === "sign" || padEmpty || !consent || (canOtp ? otp.length !== 6 : skipReason.trim().length < 5)}
                className="w-full py-3 rounded-xl bg-[#E8540A] text-white font-bold text-sm disabled:opacity-40 flex items-center justify-center gap-2">
                {busy === "sign" && <Loader2 size={15} className="animate-spin" />} Confirm and sign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
