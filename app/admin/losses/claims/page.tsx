"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Umbrella, Eye } from "lucide-react";
import toast from "react-hot-toast";
import { lossesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CLAIM_STATUS_META, ClaimStatus, InsuranceClaim, typeLabel, rupees, fmtDate } from "@/lib/losses";

// Every insurance claim, newest first. Claims are filed and updated from the
// loss record they belong to.
export default function InsuranceClaimsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<InsuranceClaim[]>([]);
  const [totals, setTotals] = useState({ claimed: 0, approved: 0, paid: 0, pending: 0 });
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    lossesApi.listClaims(status ? { status } : undefined)
      .then(({ data }) => { setRows(data.data || []); setTotals(data.totals); })
      .catch(() => toast.error("Failed to load insurance claims"))
      .finally(() => setLoading(false));
  }, [status]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Insurance Claims</h1>
          <p className="text-[#9090A8] text-sm">File and update a claim from its loss record; paid claims count as recoveries</p>
        </div>
        <div className="flex gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 border-[1.5px] border-[#E4E5EF] rounded-xl text-xs font-semibold text-[#4A4A6A] bg-white">
            <option value="">All statuses</option>
            <option value="filed,survey,approved">In progress</option>
            {(Object.keys(CLAIM_STATUS_META) as ClaimStatus[]).map((s) => <option key={s} value={s}>{CLAIM_STATUS_META[s].label}</option>)}
          </select>
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Claimed", value: rupees(totals.claimed), color: "#0F0F1A", filter: "" },
          { label: "Approved", value: rupees(totals.approved), color: "#7C3AED", filter: "approved" },
          { label: "Paid Out", value: rupees(totals.paid), color: "#065F46", filter: "paid" },
          { label: "Still in Progress", value: String(totals.pending), color: "#B45309", filter: "filed,survey,approved" },
        ].map((t) => {
          const active = status === t.filter;
          return (
            <button key={t.label} type="button" onClick={() => setStatus(active ? "" : t.filter)}
              className={cn("text-left bg-white rounded-2xl border p-4 transition-all", active ? "ring-2" : "border-[#E4E5EF] hover:border-[#9090A8]")}
              style={active ? { borderColor: t.color, ["--tw-ring-color" as string]: `${t.color}26` } : undefined}>
              <p className="text-2xl font-black font-syne leading-none" style={{ color: t.color }}>{t.value}</p>
              <p className="text-[#9090A8] text-[10px] font-semibold uppercase tracking-wider mt-1">{t.label}</p>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]"><Loader2 size={20} className="animate-spin" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <Umbrella size={32} className="mx-auto mb-3 text-[#E4E5EF]" />
            <p className="font-semibold">No insurance claims</p>
            <p className="text-xs mt-1">Open a damage or accident record and use “File Claim”</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {["Claim", "Vehicle", "Loss", "Filed", "Claimed", "Approved", "Paid", "Status", ""].map((h) => (
                    <th key={h} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => {
                  const loss = typeof c.lossRecordId === "object" ? c.lossRecordId : null;
                  const v = c.carId ?? c.tempoId;
                  const meta = CLAIM_STATUS_META[c.status];
                  return (
                    <tr key={c._id} onClick={() => { if (loss) router.push(`/admin/losses/${loss._id}`); }}
                      className={cn("border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors", loss && "cursor-pointer", i % 2 === 1 ? "bg-[#F8F9FC]/50" : "")}>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0F0F1A] text-sm">{c.claimNumber || "—"}</p>
                        <p className="text-xs text-[#9090A8]">{c.insurer || ""}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm text-[#0F0F1A]">{v?.name ?? "—"}</p>
                        <p className="text-xs text-[#9090A8]">{v?.registrationNo ?? ""}</p>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#4A4A6A]">
                        {loss ? <>{typeLabel(loss.type)} <span className="font-mono text-[10px] text-[#9090A8]">{loss.lossId}</span></> : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4A4A6A] whitespace-nowrap">{fmtDate(c.filedDate)}</td>
                      <td className="px-4 py-3.5 text-sm whitespace-nowrap">{rupees(c.claimedAmount)}</td>
                      <td className="px-4 py-3.5 text-sm whitespace-nowrap">{c.approvedAmount != null ? rupees(c.approvedAmount) : "—"}</td>
                      <td className="px-4 py-3.5 text-sm font-semibold text-[#065F46] whitespace-nowrap">{c.status === "paid" ? rupees(c.paidAmount) : "—"}</td>
                      <td className="px-4 py-3.5">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        {loss && (
                          <Link href={`/admin/losses/${loss._id}`} title="Open loss record"
                            className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition-colors flex items-center justify-center">
                            <Eye size={13} />
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
