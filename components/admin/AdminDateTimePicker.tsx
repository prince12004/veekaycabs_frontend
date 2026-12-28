"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar as CalIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

// Value format is the same as <input type="datetime-local">: "YYYY-MM-DDTHH:mm" (no timezone),
// so it can replace those inputs without touching any booking logic.
const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

type Parts = { y: number; m: number; d: number; h: number; min: number };
const parse = (v?: string): Parts | null => {
  const x = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || "");
  return x ? { y: +x[1], m: +x[2] - 1, d: +x[3], h: +x[4], min: +x[5] } : null;
};
const build = (p: Parts) => `${p.y}-${pad(p.m + 1)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
const dayKey = (p: { y: number; m: number; d: number }) => p.y * 10000 + p.m * 100 + p.d;
const show = (v: string) => {
  const p = parse(v); if (!p) return "";
  const h12 = p.h % 12 || 12;
  return `${pad(p.d)} ${MONTHS[p.m].slice(0, 3)} ${p.y}, ${h12}:${pad(p.min)} ${p.h < 12 ? "AM" : "PM"}`;
};
const nowParts = (): Parts => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate(), h: n.getHours(), min: n.getMinutes() }; };

export default function AdminDateTimePicker({
  value, onChange, min, placeholder = "Select date & time", icon, className, shortcuts,
}: {
  value: string; onChange: (v: string) => void;
  min?: string;            // earliest allowed "YYYY-MM-DDTHH:mm"
  placeholder?: string; icon?: React.ReactNode; className?: string;
  shortcuts?: { label: string; hours: number }[];  // offsets from `min` (or now), e.g. +1 day
}) {
  const sel = parse(value); const minP = parse(min);
  const [open, setOpen] = useState(false);
  const base = sel || minP || nowParts();
  const [view, setView] = useState({ y: base.y, m: base.m });
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; sheet: boolean }>({ top: 0, left: 0, sheet: false });

  const place = () => {
    const r = trigger.current?.getBoundingClientRect(); if (!r) return;
    const sheet = window.innerWidth < 640;
    const h = pop.current?.offsetHeight || 460; const w = 320;
    const below = window.innerHeight - r.bottom; const top = below < h + 12 && r.top > below ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    setPos({ top, left: Math.min(Math.max(8, r.left), window.innerWidth - w - 8), sheet });
  };
  useLayoutEffect(() => { if (open) place(); }, [open, view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!pop.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const move = () => place();
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    window.addEventListener("resize", move); window.addEventListener("scroll", move, true);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); window.removeEventListener("resize", move); window.removeEventListener("scroll", move, true); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const clampToMin = (p: Parts): Parts => {
    if (!minP) return p;
    const a = p.h * 60 + p.min, b = minP.h * 60 + minP.min;
    return dayKey(p) < dayKey(minP) ? { ...minP } : dayKey(p) === dayKey(minP) && a < b ? { ...p, h: minP.h, min: minP.min } : p;
  };
  const commit = (p: Parts) => onChange(build(clampToMin(p)));

  const pickDay = (d: number) => {
    // New date keeps the chosen time; with no time yet, default to 10:00 AM (or the next half hour today).
    let h = sel?.h ?? 10, min = sel?.min ?? 0;
    if (!sel) { const n = nowParts(); if (dayKey(n) === dayKey({ y: view.y, m: view.m, d })) { const t = Math.ceil((n.h * 60 + n.min + 1) / 30) * 30; h = Math.min(23, Math.floor(t / 60)); min = t % 60 === 60 ? 0 : t % 60; } }
    commit({ y: view.y, m: view.m, d, h, min });
  };
  const setTime = (patch: Partial<Parts>) => commit({ ...(sel || { ...base, h: 10, min: 0 }), ...patch });
  const h12 = sel ? sel.h % 12 || 12 : 10; const pm = sel ? sel.h >= 12 : false;
  const setH12 = (v: number) => setTime({ h: (v % 12) + (pm ? 12 : 0) });
  const setAmPm = (isPm: boolean) => setTime({ h: (sel?.h ?? 10) % 12 + (isPm ? 12 : 0) });

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1).getDay(); const count = new Date(view.y, view.m + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }, [view]);
  const today = dayKey(nowParts());
  const shiftMonth = (n: number) => setView(v => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  const applyShortcut = (hours: number) => {
    const from = minP || nowParts();
    const t = new Date(from.y, from.m, from.d, from.h, from.min + hours * 60);
    const p = { y: t.getFullYear(), m: t.getMonth(), d: t.getDate(), h: t.getHours(), min: t.getMinutes() - (t.getMinutes() % 5) };
    onChange(build(p)); setView({ y: p.y, m: p.m });
  };
  const selectCls = "h-10 rounded-lg border border-[#E4E5EF] bg-white px-2 text-sm font-semibold text-[#0F0F1A] outline-none focus:border-[#E8540A]";

  return (
    <>
      <button type="button" ref={trigger} onClick={() => { if (sel) setView({ y: sel.y, m: sel.m }); setOpen(o => !o); }}
        className={cn("w-full flex items-center gap-2 border rounded-xl px-3 py-2.5 text-sm text-left bg-white transition-colors", open ? "border-[#E8540A] ring-2 ring-[#E8540A]/15" : "border-[#E4E5EF] hover:border-[#C9CBE0]", className)}>
        <span className="text-[#9090A8] shrink-0">{icon || <CalIcon size={14} />}</span>
        <span className={cn("flex-1 truncate", value ? "text-[#0F0F1A] font-medium" : "text-[#9090A8]")}>{value ? show(value) : placeholder}</span>
        {value && <span role="button" aria-label="Clear" onClick={e => { e.stopPropagation(); onChange(""); }} className="text-[#9090A8] hover:text-[#0F0F1A]"><X size={14} /></span>}
      </button>

      {open && createPortal(
        <>
          {pos.sheet && <div className="fixed inset-0 z-[60] bg-black/40" onClick={() => setOpen(false)} />}
          <div ref={pop} role="dialog"
            style={pos.sheet ? undefined : { top: pos.top, left: pos.left, width: 320 }}
            className={cn("fixed z-[61] bg-white shadow-2xl border border-[#E4E5EF] p-4", pos.sheet ? "inset-x-0 bottom-0 rounded-t-2xl pb-6" : "rounded-2xl")}>
            <div className="flex items-center justify-between mb-3">
              <button type="button" onClick={() => shiftMonth(-1)} className="w-8 h-8 rounded-lg hover:bg-[#F3F4FA] flex items-center justify-center"><ChevronLeft size={16} /></button>
              <p className="text-sm font-bold text-[#0F0F1A]">{MONTHS[view.m]} {view.y}</p>
              <button type="button" onClick={() => shiftMonth(1)} className="w-8 h-8 rounded-lg hover:bg-[#F3F4FA] flex items-center justify-center"><ChevronRight size={16} /></button>
            </div>
            <div className="grid grid-cols-7 mb-1">{DAYS.map(d => <div key={d} className="text-[11px] font-semibold text-[#9090A8] text-center py-1">{d}</div>)}</div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {cells.map((d, i) => {
                if (!d) return <div key={i} />;
                const k = dayKey({ y: view.y, m: view.m, d });
                const disabled = !!minP && k < dayKey(minP);
                const isSel = !!sel && k === dayKey(sel);
                return (
                  <button type="button" key={i} disabled={disabled} onClick={() => pickDay(d)}
                    className={cn("h-9 rounded-lg text-sm font-medium transition-colors",
                      isSel ? "bg-[#E8540A] text-white font-bold" : disabled ? "text-[#D0D2E0] cursor-not-allowed" : "text-[#0F0F1A] hover:bg-[#FFF1EA]",
                      !isSel && k === today && !disabled && "ring-1 ring-[#E8540A] text-[#E8540A]")}>{d}</button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-[#E4E5EF]">
              <p className="text-[11px] font-semibold text-[#9090A8] uppercase tracking-wider mb-2">Time</p>
              <div className="flex items-center gap-2">
                <select aria-label="Hour" value={h12} onChange={e => setH12(+e.target.value)} className={selectCls}>{Array.from({ length: 12 }, (_, i) => i + 1).map(h => <option key={h} value={h}>{h}</option>)}</select>
                <span className="font-bold text-[#9090A8]">:</span>
                <select aria-label="Minute" value={sel ? Math.round(sel.min / 5) * 5 % 60 : 0} onChange={e => setTime({ min: +e.target.value })} className={selectCls}>{MINUTES.map(m => <option key={m} value={m}>{pad(m)}</option>)}</select>
                <div className="flex rounded-lg border border-[#E4E5EF] overflow-hidden ml-1">
                  {["AM", "PM"].map(l => (
                    <button type="button" key={l} onClick={() => setAmPm(l === "PM")}
                      className={cn("h-10 px-3 text-sm font-bold", (l === "PM") === pm ? "bg-[#E8540A] text-white" : "bg-white text-[#4A4A6A] hover:bg-[#F3F4FA]")}>{l}</button>
                  ))}
                </div>
              </div>
            </div>

            {shortcuts && shortcuts.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {shortcuts.map(s => <button type="button" key={s.label} onClick={() => applyShortcut(s.hours)} className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#F3F4FA] text-[#4A4A6A] hover:bg-[#FFF1EA] hover:text-[#E8540A]">{s.label}</button>)}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between">
              <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="text-xs font-semibold text-[#9090A8] hover:text-[#0F0F1A]">Clear</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => { const n = nowParts(); const p = { ...n, min: n.min - (n.min % 5) }; commit(p); setView({ y: p.y, m: p.m }); }} className="text-xs font-semibold px-3 py-2 rounded-lg border border-[#E4E5EF] hover:bg-[#F8F9FC]">Now</button>
                <button type="button" onClick={() => setOpen(false)} disabled={!sel} className="text-xs font-bold px-4 py-2 rounded-lg bg-[#E8540A] text-white disabled:opacity-40">Done</button>
              </div>
            </div>
          </div>
        </>, document.body)}
    </>
  );
}
