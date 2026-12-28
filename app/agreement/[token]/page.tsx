"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, FileText, Loader2, ShieldCheck, Download, AlertCircle, Phone } from "lucide-react";
import { agreementPublic, AgreementReview, ApiFail } from "@/lib/agreementPublic";

const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const when = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F4F5FA]">
      <header className="bg-white border-b border-[#E4E5EF]">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Veekay Cabs" className="h-8 w-auto" />
          <span className="text-xs font-semibold text-[#4A4A6A] flex items-center gap-1.5"><ShieldCheck size={14} className="text-[#047857]" /> Secure page</span>
        </div>
      </header>
      <main className="max-w-xl mx-auto px-4 py-6 space-y-4">{children}</main>
      <p className="text-center text-[11px] text-[#9090A8] pb-8 px-4">This private link was sent to you by Veekay Cabs. Do not share it with anyone.</p>
    </div>
  );
}

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white rounded-2xl border border-[#E4E5EF] p-5 ${className}`}>{children}</div>
);
const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm"><span className="text-[#6B6B85]">{k}</span><span className={`text-right ${strong ? "font-bold text-[#0F0F1A]" : "font-semibold text-[#0F0F1A]"}`}>{v}</span></div>
);

export default function AgreementApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AgreementReview | null>(null);
  const [fail, setFail] = useState<ApiFail | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"" | "otp" | "approve" | "pdf">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ approvedAt: string; downloadUrl: string } | null>(null);

  useEffect(() => {
    agreementPublic.review(token).then((r) => {
      if (r.ok) { setData(r.data); if (r.data.approved) setDone({ approvedAt: r.data.approvedAt || "", downloadUrl: r.data.downloadUrl || "" }); }
      else setFail(r.error);
      setLoading(false);
    });
  }, [token]);

  const readPdf = async () => {
    // Open the tab first (mobile browsers block pop-ups opened after waiting), then point it at the PDF.
    const w = window.open("", "_blank");
    setBusy("pdf"); setError("");
    try {
      const res = await fetch(agreementPublic.pdfUrl(token));
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      if (w) w.location.href = url; else window.location.href = url;
    } catch { w?.close(); setError("Could not open the agreement. Please try again."); }
    setBusy("");
  };
  const sendOtp = async () => {
    setBusy("otp"); setError(""); setNote("");
    const r = await agreementPublic.sendOtp(token);
    setBusy("");
    if (r.ok) { setOtpSent(true); setNote(`OTP sent to ${r.data.sentTo}`); } else setError(r.error.message);
  };
  const approve = async () => {
    setBusy("approve"); setError("");
    const r = await agreementPublic.approve(token, otp, consent);
    setBusy("");
    if (r.ok) setDone({ approvedAt: r.data.approvedAt, downloadUrl: r.data.downloadUrl });
    else if (r.error.code === "CHANGED" || r.error.code === "LINK_INVALID" || r.error.code === "LINK_EXPIRED") setFail(r.error);
    else setError(r.error.message);
  };

  if (loading) return <Shell><Card className="flex items-center justify-center gap-2 py-12 text-sm text-[#6B6B85]"><Loader2 className="animate-spin" size={18} /> Loading your agreement…</Card></Shell>;

  if (fail && !data) return (
    <Shell><Card className="text-center py-10">
      <AlertCircle className="mx-auto text-[#D97706] mb-3" size={36} />
      <p className="font-bold text-[#0F0F1A] mb-1">{fail.code === "LINK_EXPIRED" ? "This link has expired" : "This link is not available"}</p>
      <p className="text-sm text-[#6B6B85]">{fail.message}</p>
    </Card></Shell>
  );

  if (!data) return null;
  const co = data.company;

  if (fail) return (
    <Shell><Card className="text-center py-10">
      <AlertCircle className="mx-auto text-[#D97706] mb-3" size={36} />
      <p className="font-bold text-[#0F0F1A] mb-1">Please ask for a new link</p>
      <p className="text-sm text-[#6B6B85]">{fail.message}</p>
      {co.phone && <a href={`tel:${co.phone}`} className="inline-flex items-center gap-2 mt-4 text-sm font-semibold text-[#E8540A]"><Phone size={14} /> {co.phone}</a>}
    </Card></Shell>
  );

  if (done) return (
    <Shell>
      <Card className="text-center py-8">
        <CheckCircle2 className="mx-auto text-[#047857] mb-3" size={48} />
        <h1 className="text-xl font-bold text-[#0F0F1A]">Agreement approved</h1>
        <p className="text-sm text-[#6B6B85] mt-1">Thank you, {data.customerName}. Your rental agreement {data.agreementNo} is complete{done.approvedAt ? ` (${when(done.approvedAt)})` : ""}.</p>
        {done.downloadUrl && (
          <a href={done.downloadUrl} className="inline-flex items-center justify-center gap-2 mt-5 w-full sm:w-auto px-6 py-3 rounded-xl bg-[#E8540A] text-white font-bold text-sm"><Download size={16} /> Download signed agreement</a>
        )}
        <p className="text-xs text-[#9090A8] mt-4">A copy is also emailed to you if we have your email address on file.</p>
      </Card>
    </Shell>
  );

  const b = data.booking; const c = data.charges;
  const ready = consent && otp.length === 6 && data.canOtp;
  return (
    <Shell>
      <div>
        <h1 className="text-xl font-bold text-[#0F0F1A]">Hi {data.customerName.split(" ")[0] || "there"}, please review your agreement</h1>
        <p className="text-sm text-[#6B6B85] mt-1">Check the details below, read the full agreement, then approve it with an OTP.</p>
      </div>

      <Card>
        <p className="text-[11px] font-bold tracking-wider text-[#E8540A] uppercase mb-2">Your booking · {b.bookingId}</p>
        <Row k="Car" v={`${b.car} (${b.registrationNo})`} strong />
        <Row k={b.doorstepDelivery ? "Delivery" : "Pickup"} v={`${when(b.startTime)}`} />
        <Row k="Return" v={when(b.endTime)} />
        <Row k="Duration" v={b.duration} />
        <Row k="Location" v={b.pickupLocation || "—"} />
      </Card>

      <Card>
        <p className="text-[11px] font-bold tracking-wider text-[#E8540A] uppercase mb-2">Charges</p>
        <Row k="Rental charges" v={inr(c.rent)} />
        {c.gst > 0 && <Row k="GST" v={inr(c.gst)} />}
        {c.doorstep > 0 && <Row k="Doorstep charge" v={inr(c.doorstep)} />}
        <Row k="Security deposit (refundable)" v={inr(c.securityDeposit)} />
        <div className="border-t border-[#E4E5EF] my-1.5" />
        <Row k="Total" v={inr(c.total)} strong />
        <Row k="Paid" v={inr(c.paid)} />
        <Row k="Balance due" v={inr(c.balance)} strong />
      </Card>

      <button onClick={readPdf} disabled={!!busy} className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl border-2 border-[#E8540A] text-[#E8540A] font-bold text-sm bg-white">
        {busy === "pdf" ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />} Read the full agreement (PDF)
      </button>

      <Card className="space-y-4">
        <p className="text-[11px] font-bold tracking-wider text-[#E8540A] uppercase">Approve</p>
        {!data.canOtp ? (
          <p className="text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">We could not find a valid mobile number to send an OTP to. Please contact {co.name}{co.phone ? ` on ${co.phone}` : ""} to complete this at handover.</p>
        ) : (
          <>
            <div>
              <p className="text-sm font-semibold text-[#0F0F1A] mb-2">1. Verify your mobile ({data.mobileMasked})</p>
              <div className="flex gap-2">
                <button onClick={sendOtp} disabled={busy === "otp"} className="px-4 py-3 rounded-xl border border-[#E4E5EF] text-sm font-semibold whitespace-nowrap">
                  {busy === "otp" ? "Sending…" : otpSent ? "Resend OTP" : "Send OTP"}
                </button>
                <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit OTP"
                  className="flex-1 min-w-0 border border-[#E4E5EF] rounded-xl px-4 py-3 text-base tracking-widest outline-none focus:border-[#E8540A]" />
              </div>
              {note && <p className="text-xs text-[#047857] mt-1.5">{note}</p>}
            </div>
            <label className="flex items-start gap-3 text-sm text-[#4A4A6A] cursor-pointer">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#E8540A] shrink-0" />
              <span>{data.consentText}</span>
            </label>
          </>
        )}
        {error && <p className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">{error}</p>}
        <button onClick={approve} disabled={!ready || busy === "approve"} className="w-full py-4 rounded-xl bg-[#E8540A] text-white font-bold text-base disabled:opacity-40 flex items-center justify-center gap-2">
          {busy === "approve" && <Loader2 size={18} className="animate-spin" />} Approve agreement
        </button>
        <p className="text-[11px] text-[#9090A8] text-center">By approving, you electronically sign this agreement. Your approval, time, OTP check and device details are recorded.</p>
      </Card>
    </Shell>
  );
}
