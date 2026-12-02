"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Link2, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { lossesApi, adminMaintenanceApi } from "@/lib/api";
import { canView } from "@/lib/adminPermissions";
import { LossRecord, typeLabel, fmtDate } from "@/lib/losses";

// Loss records for one car, loaded once per car and shared by every picker
// on the page.
const cache = new Map<string, Promise<LossRecord[]>>();
const lossesForCar = (carId: string) => {
  if (!cache.has(carId)) {
    cache.set(carId, lossesApi.list({ carId, limit: 100 })
      .then(({ data }) => (data.data || []) as LossRecord[])
      .catch(() => { cache.delete(carId); return []; }));
  }
  return cache.get(carId)!;
};

function useCarLosses(carId: string) {
  const [losses, setLosses] = useState<LossRecord[]>([]);
  const allowed = canView("lossManagement");
  useEffect(() => {
    if (!allowed || !carId) return;
    let live = true;
    lossesForCar(carId).then((l) => { if (live) setLosses(l); });
    return () => { live = false; };
  }, [carId, allowed]);
  return { losses, allowed };
}

const optionLabel = (l: LossRecord) => `${l.lossId} · ${typeLabel(l.type)} · ${fmtDate(l.incidentDate)}`;

// Form field: "This bill pays for loss…" — used when adding a maintenance entry.
export default function LossLinkSelect({ carId, value, onChange, className }: {
  carId: string; value: string; onChange: (v: string) => void; className?: string;
}) {
  const { losses, allowed } = useCarLosses(carId);
  if (!allowed || losses.length === 0) return null;
  return (
    <div>
      <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Repair for a loss (optional)</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className={className ?? "w-full border border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#E8540A] bg-white"}>
        <option value="">Not linked</option>
        {losses.map((l) => <option key={l._id} value={l._id}>{optionLabel(l)}</option>)}
      </select>
      <p className="text-[10px] text-[#9090A8] mt-1">The bill becomes the loss&apos;s actual cost.</p>
    </div>
  );
}

// On an existing maintenance entry: shows its link and lets you change it.
export function LossLinkInline({ logId, carId, value, onLinked }: {
  logId: string; carId: string; value?: string; onLinked?: () => void;
}) {
  const { losses, allowed } = useCarLosses(carId);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!allowed) return null;
  const linked = losses.find((l) => l._id === value);

  const save = async (lossRecordId: string) => {
    setSaving(true);
    try {
      await adminMaintenanceApi.update(logId, { lossRecordId });
      cache.delete(carId); // costs on those losses just changed
      toast.success(lossRecordId ? "Linked to loss" : "Unlinked");
      setEditing(false);
      onLinked?.();
    } catch (err) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to link");
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1 mt-1">
        <select autoFocus defaultValue={value || ""} disabled={saving} onChange={(e) => save(e.target.value)}
          className="border border-[#E4E5EF] rounded-lg px-2 py-1 text-[11px] bg-white max-w-[220px]">
          <option value="">Not linked</option>
          {losses.map((l) => <option key={l._id} value={l._id}>{optionLabel(l)}</option>)}
        </select>
        {saving ? <Loader2 size={11} className="animate-spin text-[#9090A8]" /> : (
          <button type="button" onClick={() => setEditing(false)} className="text-[10px] text-[#9090A8]">cancel</button>
        )}
      </span>
    );
  }
  if (value) {
    return (
      <span className="inline-flex items-center gap-1.5 mt-1 text-[10px]">
        <Link href={`/admin/losses/${value}`} className="font-bold text-[#B91C1C] flex items-center gap-1">
          <Link2 size={10} /> {linked ? linked.lossId : "Loss record"}
        </Link>
        <button type="button" onClick={() => setEditing(true)} className="text-[#9090A8] hover:text-[#4A4A6A]">change</button>
      </span>
    );
  }
  if (losses.length === 0) return null;
  return (
    <button type="button" onClick={() => setEditing(true)} className="mt-1 inline-flex items-center gap-1 text-[10px] text-[#9090A8] hover:text-[#E8540A]">
      <Link2 size={10} /> Link to loss
    </button>
  );
}
