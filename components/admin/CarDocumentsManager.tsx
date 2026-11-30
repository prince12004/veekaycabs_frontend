"use client";

import { useRef, useState } from "react";
import { CalendarDays, ExternalLink, FileText, Loader2, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { adminCarsApi } from "@/lib/api";

export const CAR_DOC_TYPES = [
  { key: "rc", label: "RC Book", color: "#3B82F6" },
  { key: "insurance", label: "Insurance", color: "#10B981" },
  { key: "puc", label: "PUC Certificate", color: "#F59E0B" },
  { key: "fitness", label: "Fitness Certificate", color: "#8B5CF6" },
  { key: "roadTax", label: "Road Tax", color: "#EF4444" },
  { key: "permit", label: "Permit", color: "#0EA5E9" },
] as const;

export type CarDocType = typeof CAR_DOC_TYPES[number]["key"];
export interface CarDoc { url?: string; expiry?: string | null }
export type CarDocs = Partial<Record<CarDocType, CarDoc>>;
// What the Add Car form holds until the car exists.
export type PendingDocs = Partial<Record<CarDocType, { file?: File; expiry?: string }>>;

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp";
const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export const validateDocFile = (file: File): string | null => {
  if (!OK_TYPES.includes(file.type)) return "Use a PDF, JPG, PNG or WebP file";
  if (file.size > MAX_BYTES) return "File is too large (max 10 MB)";
  return null;
};

const toDateInput = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const daysLeft = (d?: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400000) : null);

function Status({ doc }: { doc?: CarDoc }) {
  const days = daysLeft(doc?.expiry);
  const [label, cls] = !doc?.url
    ? ["Not uploaded", "bg-[#9090A8]/10 text-[#9090A8]"]
    : days === null
      ? ["Uploaded", "bg-[#10B981]/10 text-[#10B981]"]
      : days < 0
        ? [`Expired ${Math.abs(days)}d ago`, "bg-[#EF4444]/10 text-[#EF4444]"]
        : days <= 30
          ? [`${days}d left`, "bg-[#F59E0B]/10 text-[#B45309]"]
          : ["Valid", "bg-[#10B981]/10 text-[#10B981]"];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${cls}`}>{label}</span>;
}

interface LiveProps {
  carId: string;
  documents?: CarDocs;
  onChange: (docs: CarDocs) => void;
  only?: CarDocType[];
}

// Uploads, replaces, re-dates and deletes a car's documents one at a time,
// saving each change immediately. Saving the rest of the car form never
// touches these.
export function CarDocumentsLive({ carId, documents = {}, onChange, only }: LiveProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [dates, setDates] = useState<Partial<Record<CarDocType, string>>>({});
  const inputs = useRef<Partial<Record<CarDocType, HTMLInputElement | null>>>({});

  const run = async (key: CarDocType, action: () => Promise<{ data: { data: CarDocs } }>, done: string) => {
    setBusy(key);
    try {
      const { data } = await action();
      onChange(data.data || {});
      toast.success(done);
      return true;
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not save the document");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const upload = async (key: CarDocType, label: string, file: File) => {
    const problem = validateDocFile(file);
    if (problem) { toast.error(problem); return; }
    const fd = new FormData();
    fd.append("file", file);
    if (dates[key] !== undefined) fd.append("expiry", dates[key] || "");
    const replaced = !!documents[key]?.url;
    await run(key, () => adminCarsApi.uploadDocument(carId, key, fd), `${label} ${replaced ? "replaced" : "uploaded"}`);
    if (inputs.current[key]) inputs.current[key]!.value = "";
  };

  const saveDate = async (key: CarDocType, label: string) => {
    const fd = new FormData();
    fd.append("expiry", dates[key] || "");
    if (await run(key, () => adminCarsApi.uploadDocument(carId, key, fd), `${label} expiry saved`)) {
      setDates((d) => { const next = { ...d }; delete next[key]; return next; });
    }
  };

  const remove = async (key: CarDocType, label: string) => {
    if (!confirm(`Delete the ${label} document and its expiry date? This can't be undone.`)) return;
    await run(key, () => adminCarsApi.deleteDocument(carId, key), `${label} deleted`);
  };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {CAR_DOC_TYPES.filter((t) => !only || only.includes(t.key)).map(({ key, label, color }) => {
        const doc = documents[key];
        const working = busy === key;
        const dateValue = dates[key] ?? toDateInput(doc?.expiry);
        const dateChanged = dates[key] !== undefined && dates[key] !== toDateInput(doc?.expiry);
        return (
          <div key={key} className="space-y-3 rounded-2xl border border-[#E4E5EF] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}18` }}><FileText size={15} style={{ color }} /></span>
                <p className="truncate text-sm font-semibold text-[#0F0F1A]">{label}</p>
              </div>
              <Status doc={doc} />
            </div>

            {doc?.url && (
              <div className="flex items-center gap-2">
                <a href={doc.url} target="_blank" rel="noopener noreferrer"
                  className="flex flex-1 items-center gap-2 rounded-xl border border-[#E4E5EF] bg-[#F8F9FC] px-3 py-2 text-xs font-medium text-[#0F0F1A] hover:border-[#E8540A]">
                  <ExternalLink size={12} className="text-[#E8540A]" /> View document
                </a>
                <button type="button" onClick={() => remove(key, label)} disabled={working} aria-label={`Delete ${label}`}
                  className="grid h-8 w-8 place-items-center rounded-xl border border-[#E4E5EF] text-[#EF4444] hover:border-[#EF4444] disabled:opacity-40">
                  <Trash2 size={13} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <CalendarDays size={14} className="shrink-0 text-[#9090A8]" />
              <input type="date" value={dateValue} aria-label={`${label} expiry`}
                onChange={(e) => setDates((d) => ({ ...d, [key]: e.target.value }))}
                className="min-w-0 flex-1 rounded-xl border border-[#E4E5EF] bg-[#F8F9FC] px-3 py-2 text-xs outline-none focus:border-[#E8540A]" />
              {dateChanged && (
                <button type="button" onClick={() => saveDate(key, label)} disabled={working}
                  className="rounded-xl bg-[#0F0F1A] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Save</button>
              )}
            </div>

            <input ref={(el) => { inputs.current[key] = el; }} id={`doc-${carId}-${key}`} type="file" accept={ACCEPT} className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(key, label, f); }} />
            <label htmlFor={`doc-${carId}-${key}`}
              className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E4E5EF] px-3 py-2.5 text-xs font-semibold text-[#4A4A6A] transition-colors hover:border-[#E8540A] hover:text-[#E8540A] ${working ? "pointer-events-none opacity-60" : ""}`}>
              {working ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              {working ? "Saving…" : doc?.url ? "Replace file" : "Upload file"} <span className="font-normal text-[#9090A8]">(PDF / image, max 10 MB)</span>
            </label>
          </div>
        );
      })}
    </div>
  );
}

interface PendingProps {
  value: PendingDocs;
  onChange: (docs: PendingDocs) => void;
}

// Add Car version: picks files and expiry dates, which are uploaded right
// after the car is created (see uploadPendingDocs).
export function CarDocumentsPending({ value, onChange }: PendingProps) {
  const set = (key: CarDocType, patch: { file?: File | undefined; expiry?: string }) =>
    onChange({ ...value, [key]: { ...value[key], ...patch } });

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {CAR_DOC_TYPES.map(({ key, label, color }) => {
        const entry = value[key] || {};
        return (
          <div key={key} className="space-y-3 rounded-2xl border border-[#E4E5EF] bg-white p-4">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}18` }}><FileText size={15} style={{ color }} /></span>
              <p className="text-sm font-semibold text-[#0F0F1A]">{label}</p>
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays size={14} className="shrink-0 text-[#9090A8]" />
              <input type="date" value={entry.expiry || ""} aria-label={`${label} expiry`} onChange={(e) => set(key, { expiry: e.target.value })}
                className="min-w-0 flex-1 rounded-xl border border-[#E4E5EF] bg-[#F8F9FC] px-3 py-2 text-xs outline-none focus:border-[#E8540A]" />
            </div>
            <input id={`new-doc-${key}`} type="file" accept={ACCEPT} className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const problem = validateDocFile(f);
                if (problem) { toast.error(`${label}: ${problem}`); return; }
                set(key, { file: f });
              }} />
            {entry.file ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#E4E5EF] bg-[#F8F9FC] px-3 py-2 text-xs">
                <FileText size={12} className="shrink-0 text-[#E8540A]" />
                <span className="min-w-0 flex-1 truncate font-medium text-[#0F0F1A]">{entry.file.name}</span>
                <label htmlFor={`new-doc-${key}`} className="cursor-pointer font-semibold text-[#E8540A]">Change</label>
                <button type="button" onClick={() => set(key, { file: undefined })} aria-label={`Remove ${label} file`} className="text-[#EF4444]"><Trash2 size={12} /></button>
              </div>
            ) : (
              <label htmlFor={`new-doc-${key}`}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E4E5EF] px-3 py-2.5 text-xs font-semibold text-[#4A4A6A] hover:border-[#E8540A] hover:text-[#E8540A]">
                <Upload size={13} /> Choose file <span className="font-normal text-[#9090A8]">(PDF / image, max 10 MB)</span>
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Uploads the Add Car form's documents to the newly created car. Returns the
// labels of any that failed so the caller can tell the admin.
export async function uploadPendingDocs(carId: string, docs: PendingDocs): Promise<string[]> {
  const failed: string[] = [];
  for (const { key, label } of CAR_DOC_TYPES) {
    const entry = docs[key];
    if (!entry?.file && !entry?.expiry) continue;
    const fd = new FormData();
    if (entry.file) fd.append("file", entry.file);
    if (entry.expiry) fd.append("expiry", entry.expiry);
    try {
      await adminCarsApi.uploadDocument(carId, key, fd);
    } catch {
      failed.push(label);
    }
  }
  return failed;
}
