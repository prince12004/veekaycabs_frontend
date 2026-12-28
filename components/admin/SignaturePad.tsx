"use client";

import { useEffect, useImperativeHandle, useRef, forwardRef, useState } from "react";

export type SignaturePadHandle = { clear: () => void; toDataUrl: () => string | null; isEmpty: () => boolean };

// Plain canvas signature box (finger, stylus or mouse). No extra dependency.
const SignaturePad = forwardRef<SignaturePadHandle, { height?: number; onChange?: (empty: boolean) => void }>(
  ({ height = 180, onChange }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawing = useRef(false);
    const [empty, setEmpty] = useState(true);

    const setup = () => {
      const c = canvasRef.current; if (!c) return;
      const ratio = window.devicePixelRatio || 1;
      const w = c.parentElement?.clientWidth || 400;
      c.width = w * ratio; c.height = height * ratio;
      c.style.width = `${w}px`; c.style.height = `${height}px`;
      const ctx = c.getContext("2d")!;
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0F172A";
    };
    useEffect(() => { setup(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const pos = (e: React.PointerEvent) => {
      const r = canvasRef.current!.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: React.PointerEvent) => {
      e.preventDefault();
      canvasRef.current!.setPointerCapture(e.pointerId);
      drawing.current = true;
      const ctx = canvasRef.current!.getContext("2d")!; const p = pos(e);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 0.1, p.y + 0.1); ctx.stroke();
    };
    const move = (e: React.PointerEvent) => {
      if (!drawing.current) return;
      const ctx = canvasRef.current!.getContext("2d")!; const p = pos(e);
      ctx.lineTo(p.x, p.y); ctx.stroke();
      if (empty) { setEmpty(false); onChange?.(false); }
    };
    const up = () => { drawing.current = false; };

    const clear = () => {
      const c = canvasRef.current; if (!c) return;
      c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
      setEmpty(true); onChange?.(true);
    };
    useImperativeHandle(ref, () => ({
      clear,
      isEmpty: () => empty,
      toDataUrl: () => {
        const c = canvasRef.current; if (!c || empty) return null;
        // White background so the PDF/PNG is readable everywhere.
        const out = document.createElement("canvas"); out.width = c.width; out.height = c.height;
        const o = out.getContext("2d")!; o.fillStyle = "#fff"; o.fillRect(0, 0, out.width, out.height); o.drawImage(c, 0, 0);
        return out.toDataURL("image/png");
      },
    }));

    return (
      <div className="relative border-2 border-dashed border-[#C9CBE0] rounded-xl bg-white overflow-hidden touch-none select-none">
        <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} className="block touch-none" />
        {empty && <p className="absolute inset-0 flex items-center justify-center text-sm text-[#B0B2C8] pointer-events-none">Sign here</p>}
        <button type="button" onClick={clear} className="absolute top-2 right-2 text-xs font-semibold text-[#4A4A6A] bg-[#F3F4FA] hover:bg-[#E4E5EF] px-2.5 py-1 rounded-lg">Clear</button>
      </div>
    );
  }
);
SignaturePad.displayName = "SignaturePad";
export default SignaturePad;
