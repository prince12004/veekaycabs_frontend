"use client";

import { useCallback, useEffect, useState } from "react";
import { Link as LinkIcon, Loader2, RefreshCw, Copy, CheckCircle } from "lucide-react";
import toast from "react-hot-toast";
import { paymentLinksApi } from "@/lib/api";
import { canAdd, canEdit } from "@/lib/adminPermissions";
import PaymentLinkModal from "@/components/admin/PaymentLinkModal";
import { LINK_STATUS_META, PaymentLinkRow, rupees, fmtDate } from "@/lib/losses";

// Payment links sent for one loss, and a button to send a new one.
export default function LossPaymentLinks({ lossId, canSend, onPaid }: { lossId: string; canSend: boolean; onPaid: () => void }) {
  const [rows, setRows] = useState<PaymentLinkRow[]>([]);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const allowed = canAdd("paymentLinks") || canEdit("lossManagement");

  const load = useCallback(() => {
    paymentLinksApi.list({ lossRecordId: lossId }).then(({ data }) => setRows(data.data || [])).catch(() => setRows([]));
  }, [lossId]);
  useEffect(() => { load(); }, [load]);

  const refresh = async (r: PaymentLinkRow) => {
    setBusyId(r._id);
    try {
      const { data } = await paymentLinksApi.refresh(r._id);
      if (data.data?.status === "paid") { toast.success("Paid — recorded"); onPaid(); } else toast("Not paid yet");
      load();
    } catch { toast.error("Could not check with Razorpay"); } finally { setBusyId(null); }
  };

  const copy = (r: PaymentLinkRow) => {
    if (!r.link) return;
    navigator.clipboard.writeText(r.link).then(() => { setCopied(r._id); setTimeout(() => setCopied(null), 2000); });
  };

  if (!allowed && rows.length === 0) return null;

  return (
    <div className="space-y-2">
      {allowed && canSend && (
        <button onClick={() => setOpen(true)}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1E40AF] text-white text-xs font-bold">
          <LinkIcon size={13} /> Send Payment Link
        </button>
      )}
      {rows.length > 0 && (
        <div className="pt-2 border-t border-[#E4E5EF] space-y-1.5">
          <p className="text-[10px] font-bold text-[#9090A8] uppercase tracking-wider">Payment links</p>
          {rows.map((r) => {
            const m = LINK_STATUS_META[r.status];
            return (
              <div key={r._id} className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#0F0F1A]">{rupees(r.amount)}</span>
                <span className="text-[#9090A8]">{fmtDate(r.createdAt)}</span>
                <span className="font-bold px-1.5 py-0.5 rounded-full text-[10px]" style={{ color: m.color, background: m.bg }}>{m.label}</span>
                <span className="flex-1" />
                {r.status === "created" && (
                  <>
                    <button onClick={() => copy(r)} title="Copy link" className="text-[#9090A8] hover:text-[#4A4A6A]">
                      {copied === r._id ? <CheckCircle size={12} /> : <Copy size={12} />}
                    </button>
                    <button onClick={() => refresh(r)} disabled={busyId === r._id} title="Check payment status" className="text-[#9090A8] hover:text-[#1E40AF]">
                      {busyId === r._id ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      {open && <PaymentLinkModal lossRecordId={lossId} onClose={() => { setOpen(false); load(); }} onCreated={() => load()} />}
    </div>
  );
}
