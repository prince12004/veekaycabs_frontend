import { STATUS_META, LossStatus } from "@/lib/losses";

export default function LossStatusBadge({ status }: { status: LossStatus }) {
  const m = STATUS_META[status] ?? STATUS_META.open;
  return (
    <span className="text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ color: m.color, background: m.bg }}>
      {m.label}
    </span>
  );
}
