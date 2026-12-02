"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TrendingDown, Plus, Loader2 } from "lucide-react";
import { lossesApi } from "@/lib/api";
import { canAdd, canView } from "@/lib/adminPermissions";
import LossStatusBadge from "@/components/admin/LossStatusBadge";
import { LossRecord, typeLabel, rupees, lossCost } from "@/lib/losses";

// Loss Register records for one booking, shown on the booking detail page.
// `refreshKey` changes when the closing bill is (re)saved, so the card
// picks up records the server just created from it.
// Pass `tempoBookingId` instead of `bookingId` on a Tempo Traveller booking.
export default function BookingLossesCard({ bookingId, tempoBookingId, refreshKey }: { bookingId?: string; tempoBookingId?: string; refreshKey?: string }) {
  const [rows, setRows] = useState<LossRecord[] | null>(null);
  const allowed = canView("lossManagement");
  const param: Record<string, string> = tempoBookingId ? { tempoBookingId } : { bookingId: bookingId || "" };
  const newHref = tempoBookingId ? `/admin/losses/new?tempoBookingId=${tempoBookingId}` : `/admin/losses/new?bookingId=${bookingId}`;

  useEffect(() => {
    if (!allowed || (!bookingId && !tempoBookingId)) return;
    lossesApi.list({ ...param, limit: 50 })
      .then(({ data }) => setRows(data.data || []))
      .catch(() => setRows([]));
  }, [bookingId, tempoBookingId, refreshKey, allowed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!allowed) return null;

  return (
    <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E5EF]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FEE2E2] flex items-center justify-center"><TrendingDown size={16} className="text-[#B91C1C]" /></div>
          <div>
            <p className="font-bold text-[#0F0F1A] text-sm">Losses</p>
            <p className="text-xs text-[#9090A8]">Damage, challans and other losses linked to this booking</p>
          </div>
        </div>
        {canAdd("lossManagement") && (
          <Link href={newHref}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <Plus size={12} /> Report Loss
          </Link>
        )}
      </div>
      <div className="px-6 py-3">
        {rows === null ? (
          <div className="flex items-center gap-2 text-sm text-[#9090A8] py-2"><Loader2 size={14} className="animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-[#9090A8] py-2">No losses recorded for this booking.</p>
        ) : (
          <div className="divide-y divide-[#E4E5EF]">
            {rows.map((r) => (
              <Link key={r._id} href={`/admin/losses/${r._id}`} className="flex items-center gap-3 py-2.5 hover:bg-[#F8F9FC] -mx-2 px-2 rounded-lg">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0F0F1A]">
                    {typeLabel(r.type)} <span className="font-mono text-[10px] text-[#9090A8]">{r.lossId}</span>
                  </p>
                  <p className="text-xs text-[#9090A8] truncate">{r.description}</p>
                </div>
                <div className="text-right text-xs whitespace-nowrap">
                  <p className="font-semibold text-[#0F0F1A]">{rupees(lossCost(r))}</p>
                  {r.outstanding > 0 && <p className="text-[#E8540A]">{rupees(r.outstanding)} due</p>}
                </div>
                <LossStatusBadge status={r.status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
