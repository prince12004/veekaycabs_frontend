"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, Ban, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { lossesApi, adminUsersApi } from "@/lib/api";
import { canEdit, canView } from "@/lib/adminPermissions";
import { rupees } from "@/lib/losses";

interface Risk {
  outstanding: number;
  openCount: number;
  writtenOff?: number;
  chargebackCount?: number;
  chargebackCost?: number;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Warns when a customer owes money on loss records or has a chargeback. Looks them up by id or mobile.
export default function CustomerRiskBanner({ userId, mobile }: { userId?: string; mobile?: string }) {
  const [risk, setRisk] = useState<Risk | null>(null);
  const [user, setUser] = useState<{ _id: string; name: string; isBlocked?: boolean } | null>(null);
  const [blocking, setBlocking] = useState(false);
  const digits = (mobile || "").replace(/\D/g, "");

  useEffect(() => {
    setRisk(null);
    const params = userId ? { userIds: userId } : digits.length >= 10 ? { mobile: digits } : null;
    if (!params) return;
    const t = setTimeout(() => {
      lossesApi.customerRisk(params)
        .then(({ data }) => {
          const id = userId || data.user?._id;
          setUser(data.user || null);
          setRisk(id ? data.data?.[id] ?? null : null);
        })
        .catch(() => setRisk(null));
    }, userId ? 0 : 400);
    return () => clearTimeout(t);
  }, [userId, digits]);

  const chargebacks = risk?.chargebackCount || 0;
  const lost = risk?.writtenOff || 0;
  if (!risk || (risk.outstanding <= 0 && chargebacks <= 0 && lost <= 0)) return null;
  const id = userId || user?._id;
  const owes = risk.outstanding > 0;

  const block = async () => {
    if (!id || !window.confirm("Block this customer? They won't be able to make new bookings.")) return;
    setBlocking(true);
    try {
      await adminUsersApi.toggleBlock(id);
      setUser((u) => (u ? { ...u, isBlocked: true } : u));
      toast.success("Customer blocked");
    } catch {
      toast.error("Failed to block customer");
    } finally {
      setBlocking(false);
    }
  };

  return (
    <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 flex items-start gap-3">
      <ShieldAlert size={18} className="text-[#B91C1C] shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-sm">
        {owes && (
          <>
            <p className="font-bold text-[#B91C1C]">
              {user?.name ? `${user.name} owes` : "This customer owes"} {rupees(risk.outstanding)}
            </p>
            <p className="text-xs text-[#7F1D1D] mt-0.5">
              Unrecovered on {plural(risk.openCount, "loss record")} (damage, challans or dues from earlier bookings).
            </p>
          </>
        )}
        {lost > 0 && (
          <p className={owes ? "text-xs text-[#7F1D1D] mt-1" : "font-bold text-[#B91C1C]"}>
            {owes ? "Also " : `${user?.name || "This customer"} has `}{rupees(lost)} written off as lost from earlier bookings.
          </p>
        )}
        {chargebacks > 0 && (
          <p className={owes ? "text-xs text-[#7F1D1D] mt-1" : "font-bold text-[#B91C1C]"}>
            {owes ? "Also " : `${user?.name || "This customer"} has `}disputed {plural(chargebacks, "payment")} with their bank (chargeback, {rupees(risk.chargebackCost)}).
          </p>
        )}
        {user?.isBlocked && <p className="text-xs text-[#7F1D1D] mt-0.5">Already blocked.</p>}
        <div className="flex gap-3 mt-2 flex-wrap">
          {id && canView("lossManagement") && (
            <Link href={`/admin/losses/register?userId=${id}`} className="text-xs font-bold text-[#B91C1C] underline">View losses</Link>
          )}
          {id && user && !user.isBlocked && canEdit("userList") && (
            <button type="button" onClick={block} disabled={blocking} className="text-xs font-bold text-[#B91C1C] flex items-center gap-1">
              {blocking ? <Loader2 size={11} className="animate-spin" /> : <Ban size={11} />} Block customer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
