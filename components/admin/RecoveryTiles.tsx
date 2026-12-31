"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HandCoins, CheckCircle2, Ban, Layers } from "lucide-react";
import { lossesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { rupees } from "@/lib/losses";

export type RecoveryView = "pending" | "collected" | "lost" | "bookings";
interface Part { customers: number; items: number; amount: number }

const TILES: { view: RecoveryView; title: string; note: string; href: string; icon: typeof HandCoins; color: string; bg: string }[] = [
  { view: "bookings", title: "All Bookings Pending", note: "Running, upcoming, completed and closed", href: "/admin/losses/recovery?view=bookings", icon: Layers, color: "#1D4ED8", bg: "#DBEAFE" },
  { view: "pending", title: "Total Pending Collection", note: "Still owed and being chased", href: "/admin/losses/recovery", icon: HandCoins, color: "#E8540A", bg: "#FFF3ED" },
  { view: "collected", title: "Total Collected", note: "Fully paid back", href: "/admin/losses/recovery?view=collected", icon: CheckCircle2, color: "#15803D", bg: "#DCFCE7" },
  { view: "lost", title: "Lost / Written-Off", note: "No longer being chased", href: "/admin/losses/written-off", icon: Ban, color: "#4A4A6A", bg: "#F1F2F7" },
];

// Four clickable tiles over the Recovery Queue. The numbers cover everything,
// whatever is searched or filtered below; `refreshKey` reloads them after a change.
export default function RecoveryTiles({ active, refreshKey = 0 }: { active: RecoveryView; refreshKey?: number }) {
  const [data, setData] = useState<Record<RecoveryView, Part> | null>(null);

  useEffect(() => {
    lossesApi.recoverySummary().then(({ data }) => setData(data.data)).catch(() => {});
  }, [refreshKey]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
      {TILES.map((t) => {
        const part = data?.[t.view];
        const on = active === t.view;
        const Icon = t.icon;
        return (
          <Link key={t.view} href={t.href} aria-current={on ? "page" : undefined}
            className={cn("block bg-white rounded-2xl border-[1.5px] p-4 transition-all hover:shadow-md", on ? "shadow-sm" : "border-[#E4E5EF] hover:border-[#C9CBDB]")}
            style={on ? { borderColor: t.color } : undefined}>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: t.bg, color: t.color }}><Icon size={16} /></span>
              <p className="text-xs font-bold uppercase tracking-wide text-[#4A4A6A]">{t.title}</p>
            </div>
            <p className="text-2xl font-black text-[#0F0F1A]">{part ? rupees(part.amount) : "—"}</p>
            <p className="text-xs text-[#4A4A6A] mt-0.5">
              {part ? `${part.customers} customer${part.customers === 1 ? "" : "s"} · ${part.items} ${t.view === "bookings" ? "booking" : "item"}${part.items === 1 ? "" : "s"}` : "Loading…"}
            </p>
            <p className="text-[11px] text-[#9090A8]">{t.note}</p>
          </Link>
        );
      })}
    </div>
  );
}
