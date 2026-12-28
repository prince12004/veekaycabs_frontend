"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Camera, CheckCircle2, Loader2, CreditCard } from "lucide-react";
import { agreementsApi } from "@/lib/api";

type DocView = {
  aadhaar: { front: string | null; back: string | null };
  pan: { photo: string | null };
  dl: { front: string | null; back: string | null };
};
const SLOTS: { key: string; docType: string; side: string; label: string; required: boolean; get: (d: DocView) => string | null }[] = [
  { key: "aadhaar-front", docType: "aadhaar", side: "front", label: "Aadhaar – front", required: true, get: d => d.aadhaar.front },
  { key: "aadhaar-back", docType: "aadhaar", side: "back", label: "Aadhaar – back", required: true, get: d => d.aadhaar.back },
  { key: "dl-front", docType: "dl", side: "front", label: "Driving licence – front", required: true, get: d => d.dl.front },
  { key: "dl-back", docType: "dl", side: "back", label: "Driving licence – back", required: false, get: d => d.dl.back },
  { key: "pan-photo", docType: "pan", side: "photo", label: "PAN card", required: false, get: d => d.pan.photo },
];

// Collects the customer's identity documents while creating an offline booking.
// Reports `ready` (all required documents present) and the customer's id to the parent.
export default function CustomerDocsSection({ mobile, name, onState }: { mobile: string; name: string; onState: (s: { ready: boolean; userId?: string }) => void }) {
  const digits = mobile.replace(/\D/g, "").slice(-10);
  const valid = digits.length === 10;
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string>();
  const [docs, setDocs] = useState<DocView | null>(null);
  const [busy, setBusy] = useState("");
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const apply = (d: DocView | null, id?: string) => {
    setDocs(d); setUserId(id);
    const ready = !!d && !!d.aadhaar.front && !!d.aadhaar.back && !!d.dl.front;
    onState({ ready, userId: id });
  };

  useEffect(() => {
    if (!valid) { apply(null, undefined); return; }
    let live = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await agreementsApi.lookupCustomer(digits);
        if (live) apply(data.data.documents, data.data.exists ? data.data.userId : undefined);
      } catch { if (live) apply(null, undefined); } finally { if (live) setLoading(false); }
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [digits]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (slot: (typeof SLOTS)[number], file?: File) => {
    if (!file || !valid) return;
    setBusy(slot.key);
    try {
      let id = userId;
      if (!id) { const { data } = await agreementsApi.ensureCustomer(digits, name || undefined); id = data.data.userId; }
      const { data } = await agreementsApi.uploadDocument(id!, slot.docType, slot.side, file);
      apply(data.data.documents, id);
      toast.success(`${slot.label} saved`);
    } catch (e: any) { toast.error(e?.response?.data?.message || "Upload failed"); } finally { setBusy(""); }
  };

  const ready = !!docs && !!docs.aadhaar.front && !!docs.aadhaar.back && !!docs.dl.front;
  return (
    <div className="rounded-2xl border border-[#E4E5EF] p-4 bg-[#FAFAFD]">
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider flex items-center gap-2"><CreditCard size={14} /> Customer documents <span className="text-red-500">*</span></p>
        {valid && !loading && <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${ready ? "bg-[#D1FAE5] text-[#065F46]" : "bg-[#FEF3C7] text-[#92400E]"}`}>{ready ? "Complete" : "Required before booking"}</span>}
        {loading && <Loader2 size={14} className="animate-spin text-[#9090A8]" />}
      </div>
      {!valid ? (
        <p className="text-xs text-[#9090A8]">Enter the 10-digit mobile number to add or find the customer&apos;s documents.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {SLOTS.map(slot => {
            const url = docs ? slot.get(docs) : null;
            return (
              <div key={slot.key} className="rounded-xl border border-[#E4E5EF] bg-white p-2.5">
                <p className="text-[11px] font-semibold text-[#4A4A6A] mb-1.5">{slot.label}{slot.required ? <span className="text-red-500"> *</span> : <span className="text-[#9090A8] font-normal"> (optional)</span>}</p>
                {url ? (
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={slot.label} className="w-12 h-12 object-cover rounded-lg border border-[#E4E5EF]" />
                    <div className="text-[11px]"><p className="text-[#065F46] font-semibold flex items-center gap-1"><CheckCircle2 size={12} /> Saved</p>
                      <button type="button" onClick={() => inputs.current[slot.key]?.click()} className="text-[#4338CA] underline">Replace</button></div>
                  </div>
                ) : (
                  <button type="button" onClick={() => inputs.current[slot.key]?.click()} disabled={!!busy}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-[#4A4A6A] border border-dashed border-[#C9CBE0] rounded-lg py-3 hover:bg-[#F3F4FA]">
                    {busy === slot.key ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />} Take / upload
                  </button>
                )}
                <input ref={el => { inputs.current[slot.key] = el; }} type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={e => { upload(slot, e.target.files?.[0]); e.target.value = ""; }} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
