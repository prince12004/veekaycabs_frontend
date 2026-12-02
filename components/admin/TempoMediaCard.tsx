"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, Loader2, Trash2, Zap, AlertTriangle, CheckCircle, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { adminTempoBookingsAPI } from "@/lib/api";
import { canEdit } from "@/lib/adminPermissions";
import { mediaUrl } from "@/lib/losses";

interface Media { _id: string; type: "pickup_photos" | "return_photos"; urls: string[] }
interface PartRow { part: string; pickupStatus: string; returnStatus: string; newDamage?: boolean; lowConfidence?: boolean; note?: string }
interface DentResult {
  newDamageFound?: boolean; damageCount?: number; summary?: string; confidenceNote?: string;
  partsChecked?: PartRow[]; analyzedAt?: string;
}

const isVideo = (u: string) => /\.(mp4|mov|webm|avi|mkv)(\?|$)/i.test(u) || u.includes("/video/upload/");
const human = (p: string) => p.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

// Pickup / return photos for a Tempo booking, and the AI comparison. New
// damage found by the AI opens a damage record in the Loss Register.
export default function TempoMediaCard({ bookingId, initial, onResult }: {
  bookingId: string; initial?: DentResult; onResult?: () => void;
}) {
  const editable = canEdit("tempoAdmin");
  const [media, setMedia] = useState<Media[]>([]);
  const [uploading, setUploading] = useState<"pickup" | "return" | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DentResult | null>(initial?.analyzedAt ? initial : null);
  const [error, setError] = useState<string | null>(null);
  const pickupRef = useRef<HTMLInputElement>(null);
  const returnRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    adminTempoBookingsAPI.getMedia(bookingId).then(({ data }) => setMedia(data.data || [])).catch(() => setMedia([]));
  }, [bookingId]);
  useEffect(() => { load(); }, [load]);

  const pickup = media.filter((m) => m.type === "pickup_photos");
  const ret = media.filter((m) => m.type === "return_photos");

  const upload = async (kind: "pickup" | "return", files: FileList | null) => {
    if (!files?.length) return;
    const fd = new FormData();
    fd.append("type", kind);
    Array.from(files).slice(0, 10).forEach((f) => fd.append("files", f));
    setUploading(kind);
    try {
      await adminTempoBookingsAPI.uploadMedia(bookingId, fd);
      toast.success(`${kind === "pickup" ? "Pickup" : "Return"} photos added`);
      if (kind === "return") setResult(null); // an old verdict doesn't cover the new photos
      load();
    } catch (err) { toast.error(errMsg(err, "Upload failed")); } finally { setUploading(null); }
  };

  const remove = async (m: Media, url: string) => {
    if (!window.confirm("Remove this file?")) return;
    try {
      await adminTempoBookingsAPI.deleteMedia(bookingId, m._id, url);
      load();
    } catch { toast.error("Failed to remove"); }
  };

  const run = async (force: boolean) => {
    setRunning(true);
    setError(null);
    try {
      const { data } = await adminTempoBookingsAPI.runDentDetection(bookingId, force);
      setResult(data.data);
      if (data.data?.newDamageFound) onResult?.();
    } catch (err) { setError(errMsg(err, "AI dent detection failed. Try again.")); } finally { setRunning(false); }
  };

  const Thumbs = ({ rows }: { rows: Media[] }) => (
    <div className="flex flex-wrap gap-2">
      {rows.flatMap((m) => m.urls.map((u) => (
        <div key={`${m._id}-${u}`} className="relative group w-16 h-16 rounded-lg overflow-hidden border border-[#E4E5EF] bg-[#F8F9FC]">
          <a href={mediaUrl(u)} target="_blank" rel="noopener noreferrer" className="block w-full h-full">
            {isVideo(u) ? <video src={mediaUrl(u)} className="w-full h-full object-cover" muted /> : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl(u)} alt="" className="w-full h-full object-cover" />
            )}
          </a>
          {editable && (
            <button onClick={() => remove(m, u)} title="Remove"
              className="absolute top-0.5 right-0.5 w-5 h-5 rounded bg-black/60 text-white hidden group-hover:flex items-center justify-center"><Trash2 size={10} /></button>
          )}
        </div>
      )))}
    </div>
  );

  const flagged = result?.partsChecked?.filter((p) => p.newDamage) ?? [];

  return (
    <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 space-y-4">
      <h2 className="font-bold text-[#0F0F1A] text-sm uppercase tracking-wider flex items-center gap-2"><Camera size={14} /> Photos & Dent Check</h2>

      {(["pickup", "return"] as const).map((k) => {
        const rows = k === "pickup" ? pickup : ret;
        const ref = k === "pickup" ? pickupRef : returnRef;
        return (
          <div key={k} className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#4A4A6A] uppercase tracking-wider">{k === "pickup" ? "At pickup" : "At return"} <span className="text-[#9090A8] font-normal normal-case">· {rows.reduce((s, m) => s + m.urls.length, 0)} file(s)</span></p>
              {editable && (
                <>
                  <input ref={ref} type="file" multiple accept="image/*,video/*" className="hidden" onChange={(e) => { upload(k, e.target.files); e.target.value = ""; }} />
                  <button onClick={() => ref.current?.click()} disabled={uploading !== null}
                    className="flex items-center gap-1 text-xs font-bold text-[#7C3AED] disabled:opacity-50">
                    {uploading === k ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} Add
                  </button>
                </>
              )}
            </div>
            {rows.length > 0 ? <Thumbs rows={rows} /> : <p className="text-xs text-[#9090A8]">None yet.</p>}
          </div>
        );
      })}

      <div className="pt-3 border-t border-[#E4E5EF] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#0F0F1A] flex items-center gap-1.5"><Zap size={14} className="text-[#7C3AED]" /> AI Dent Detection</p>
          {result && editable && (
            <button onClick={() => run(true)} disabled={running} className="text-xs font-semibold text-[#7C3AED] disabled:opacity-50">{running ? "Running..." : "Re-run"}</button>
          )}
        </div>
        {!result && editable && (
          <button onClick={() => run(false)} disabled={running || !pickup.length || !ret.length}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold disabled:opacity-50">
            {running ? <><Loader2 size={14} className="animate-spin" /> Analyzing...</> : <><Zap size={14} /> Compare Pickup vs Return</>}
          </button>
        )}
        {!result && (!pickup.length || !ret.length) && <p className="text-xs text-[#9090A8]">Add pickup and return photos (or video) to compare them.</p>}
        {error && <p className="text-xs text-[#EF4444] font-semibold flex items-center gap-1.5"><AlertTriangle size={13} /> {error}</p>}
        {result && (
          <div className="space-y-2">
            <div className={`rounded-xl px-3 py-2 text-sm font-semibold flex items-center gap-2 ${result.newDamageFound ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#D1FAE5] text-[#065F46]"}`}>
              {result.newDamageFound ? <AlertTriangle size={14} /> : <CheckCircle size={14} />}
              {result.newDamageFound ? `${result.damageCount} new damage point(s) found` : "No new damage found"}
            </div>
            {result.summary && <p className="text-xs text-[#4A4A6A]">{result.summary}</p>}
            {flagged.length > 0 && (
              <ul className="space-y-1">
                {flagged.map((p) => (
                  <li key={p.part} className="text-xs text-[#4A4A6A]">
                    <b>{human(p.part)}</b> — {p.pickupStatus.replace("_", " ")} → {p.returnStatus.replace("_", " ")}
                    {p.lowConfidence && <span className="text-[#B45309]"> (low confidence)</span>}
                    {p.note ? ` · ${p.note}` : ""}
                  </li>
                ))}
              </ul>
            )}
            {result.confidenceNote && <p className="text-[10px] text-[#9090A8]">{result.confidenceNote}</p>}
            {result.newDamageFound && (
              <Link href="/admin/losses/register?vehicleType=tempo" className="text-xs font-bold text-[#B91C1C] underline">A damage record was opened in Loss Management →</Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
