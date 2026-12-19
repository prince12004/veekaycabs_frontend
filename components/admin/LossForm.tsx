"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { adminCarsApi, bookingsApi, adminMaintenanceApi, lossesApi, adminTempoAPI, adminTempoBookingsAPI } from "@/lib/api";
import DatePicker from "@/components/ui/DatePicker";
import { LOSS_TYPES, LossRecord, LossType, fmtDate, rupees } from "@/lib/losses";

interface CarOpt { _id: string; name: string; registrationNo: string }
interface BookingOpt { _id: string; bookingId: string; startTime: string; endTime: string; userId?: { name: string; mobile: string } }
interface RepairOpt { _id: string; category: string; amount: number; date: string; remark?: string }
interface TempoBookingOpt { _id: string; bookingId: string; startTime: string; endTime: string; tempoId?: { _id: string } | string; userId?: { name: string; mobile: string } }

const inputCls = "w-full px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none bg-white";
const labelCls = "block text-[10px] font-bold text-[#9090A8] uppercase tracking-wider mb-1.5";

// Create (no `existing`) or edit a loss record. Pre-fills from ?bookingId=
// when opened from a booking's "Report loss" button.
export default function LossForm({ existing, presetBookingId, presetTempoBookingId }: { existing?: LossRecord; presetBookingId?: string; presetTempoBookingId?: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [cars, setCars] = useState<CarOpt[]>([]);
  const [bookings, setBookings] = useState<BookingOpt[]>([]);
  const [repairs, setRepairs] = useState<RepairOpt[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [tempos, setTempos] = useState<CarOpt[]>([]);
  const [tempoBookings, setTempoBookings] = useState<TempoBookingOpt[]>([]);
  const [vehicleType, setVehicleType] = useState<"car" | "tempo">(
    existing?.vehicleType ?? (presetTempoBookingId ? "tempo" : "car"));
  const [tempoId, setTempoId] = useState(existing?.tempoId?._id ?? "");
  const [tempoBookingId, setTempoBookingId] = useState(existing?.tempoBookingId?._id ?? presetTempoBookingId ?? "");

  const [type, setType] = useState<LossType>(existing?.type ?? "damage");
  const [carId, setCarId] = useState(existing?.carId?._id ?? "");
  const [bookingId, setBookingId] = useState(existing?.bookingId?._id ?? presetBookingId ?? "");
  const [incidentDate, setIncidentDate] = useState(existing?.incidentDate?.slice(0, 10) ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [estimatedCost, setEstimatedCost] = useState(existing ? String(existing.estimatedCost ?? "") : "");
  // A cost that comes from linked repair bills isn't shown as typed — leaving it
  // blank keeps it tied to the bills (it's in the placeholder instead).
  const [actualCost, setActualCost] = useState(
    existing?.actualCost !== undefined && existing?.actualCost !== null && !existing.actualCostFromBills ? String(existing.actualCost) : "");
  const [customerCharged, setCustomerCharged] = useState(existing ? String(existing.customerCharged ?? "") : "");
  const [challanNumber, setChallanNumber] = useState(existing?.challan?.challanNumber ?? "");
  const [companyLiability, setCompanyLiability] = useState(!!existing?.companyLiability);
  const [repairIds, setRepairIds] = useState<string[]>(existing?.maintenanceLogIds?.map((m) => m._id) ?? []);

  const autoRecord = existing && existing.source !== "manual";

  useEffect(() => {
    if (vehicleType !== "tempo") return;
    adminTempoAPI.getAll()
      .then(({ data }) => setTempos((data.data || []).map((t: CarOpt) => ({ _id: t._id, name: t.name, registrationNo: t.registrationNo }))))
      .catch(() => toast.error("Failed to load Tempo Travellers"));
    // The Tempo bookings API has no vehicle filter — load recent ones and filter here.
    adminTempoBookingsAPI.getAll({ limit: "300" })
      .then(({ data }) => {
        const list: TempoBookingOpt[] = data.data || [];
        setTempoBookings(list);
        if (presetTempoBookingId && !tempoId) {
          const b = list.find((x) => x._id === presetTempoBookingId);
          const tid = b && (typeof b.tempoId === "object" ? b.tempoId?._id : b.tempoId);
          if (tid) setTempoId(tid);
          if (b?.endTime && !incidentDate) setIncidentDate(String(b.endTime).slice(0, 10));
        }
      })
      .catch(() => setTempoBookings([]));
  }, [vehicleType]); // eslint-disable-line react-hooks/exhaustive-deps

  const tempoBookingsForVehicle = tempoBookings.filter((b) =>
    (typeof b.tempoId === "object" ? b.tempoId?._id : b.tempoId) === tempoId);

  useEffect(() => {
    adminCarsApi.getAll({ limit: 500 })
      .then(({ data }) => setCars((data.data || []).map((c: CarOpt) => ({ _id: c._id, name: c.name, registrationNo: c.registrationNo }))))
      .catch(() => toast.error("Failed to load cars"));
  }, []);

  // Opened from a booking: resolve its car so the booking list can load.
  useEffect(() => {
    if (!presetBookingId || existing) return;
    bookingsApi.getById(presetBookingId)
      .then(({ data }) => {
        const b = data.data;
        if (b?.carId?._id) setCarId(b.carId._id);
        if (b?.endTime && !incidentDate) setIncidentDate(String(b.endTime).slice(0, 10));
      })
      .catch(() => {});
  }, [presetBookingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const car = cars.find((c) => c._id === carId);

  useEffect(() => {
    if (!car) { setBookings([]); setRepairs([]); return; }
    bookingsApi.getAll({ search: car.registrationNo, limit: 50 })
      .then(({ data }) => setBookings(data.data || []))
      .catch(() => setBookings([]));
    adminMaintenanceApi.getAll({ carId: car._id, limit: 50 })
      .then(({ data }) => setRepairs(data.data || []))
      .catch(() => setRepairs([]));
  }, [car?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const repairTotal = repairs.filter((r) => repairIds.includes(r._id)).reduce((s, r) => s + r.amount, 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vehicleType === "car" && !carId) { toast.error("Select a car"); return; }
    if (vehicleType === "tempo" && !tempoId) { toast.error("Select a Tempo Traveller"); return; }
    const fd = new FormData();
    fd.append("type", type);
    fd.append("vehicleType", vehicleType);
    if (vehicleType === "tempo") {
      fd.append("tempoId", tempoId);
      fd.append("tempoBookingId", tempoBookingId);
    } else {
      fd.append("carId", carId);
      fd.append("bookingId", bookingId);
    }
    if (incidentDate) fd.append("incidentDate", incidentDate);
    fd.append("description", description);
    fd.append("estimatedCost", estimatedCost || "0");
    fd.append("customerCharged", customerCharged || "0");
    // Blank actual cost + linked repair bills → server totals the bills.
    if (actualCost !== "" || repairIds.length === 0) fd.append("actualCost", actualCost);
    if (vehicleType === "car") fd.append("maintenanceLogIds", repairIds.join(","));
    fd.append("challanNumber", challanNumber);
    fd.append("companyLiability", String(companyLiability));
    files.forEach((f) => fd.append("files", f));

    setSaving(true);
    try {
      const { data } = existing ? await lossesApi.update(existing._id, fd) : await lossesApi.create(fd);
      // A repeat entry is added into the record that already exists.
      if (data.merged) toast(data.message, { duration: 9000 });
      else toast.success(existing ? "Loss record updated" : "Loss record created");
      router.push(`/admin/losses/${data.data._id}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || "Failed to save loss record");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="p-6 space-y-5">
      <div className="flex items-center gap-3">
        <Link href={existing ? `/admin/losses/${existing._id}` : "/admin/losses/register"}
          className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center text-[#4A4A6A] hover:bg-[#F8F9FC]">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">{existing ? `Edit ${existing.lossId}` : "Report a Loss"}</h1>
          <p className="text-[#9090A8] text-sm">
            {autoRecord ? "Created automatically — the closing bill still controls the charged amount." : "Log damage, a challan, unpaid dues or any other loss."}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Loss Type *</label>
          <select value={type} onChange={(e) => setType(e.target.value as LossType)} className={inputCls}>
            {LOSS_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Incident Date</label>
          <DatePicker value={incidentDate} onChange={(v) => setIncidentDate(v || "")} placeholder="Defaults to booking end / today" />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Vehicle</label>
          <div className="inline-flex rounded-xl border border-[#E4E5EF] p-1 bg-[#F8F9FC]">
            {(["car", "tempo"] as const).map((v) => (
              <button key={v} type="button" disabled={!!existing}
                onClick={() => { setVehicleType(v); setRepairIds([]); }}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${vehicleType === v ? "bg-white text-[#E8540A] shadow-sm" : "text-[#4A4A6A]"} disabled:cursor-not-allowed`}>
                {v === "car" ? "Car" : "Tempo Traveller"}
              </button>
            ))}
          </div>
        </div>
        {vehicleType === "car" ? (
          <>
            <div>
              <label className={labelCls}>Car *</label>
              <select value={carId} onChange={(e) => { setCarId(e.target.value); setBookingId(""); setRepairIds([]); }}
                className={inputCls} disabled={!!bookingId && !!existing?.bookingId}>
                <option value="">Select a car</option>
                {cars.map((c) => <option key={c._id} value={c._id}>{c.name} · {c.registrationNo}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Booking (sets the customer)</label>
              <select value={bookingId} onChange={(e) => setBookingId(e.target.value)} className={inputCls} disabled={!carId}>
                <option value="">No booking</option>
                {bookingId && !bookings.some((b) => b._id === bookingId) && (
                  <option value={bookingId}>{existing?.bookingId?.bookingId ? `#${existing.bookingId.bookingId}` : "Selected booking"}</option>
                )}
                {bookings.map((b) => (
                  <option key={b._id} value={b._id}>
                    #{b.bookingId} · {b.userId?.name ?? "—"} · {fmtDate(b.startTime)} – {fmtDate(b.endTime)}
                  </option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <label className={labelCls}>Tempo Traveller *</label>
              <select value={tempoId} onChange={(e) => { setTempoId(e.target.value); setTempoBookingId(""); }} className={inputCls}>
                <option value="">Select a Tempo Traveller</option>
                {existing?.tempoId && !tempos.some((t) => t._id === existing.tempoId?._id) && (
                  <option value={existing.tempoId._id}>{existing.tempoId.name} · {existing.tempoId.registrationNo}</option>
                )}
                {tempos.map((t) => <option key={t._id} value={t._id}>{t.name} · {t.registrationNo}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Tempo Booking (sets the customer)</label>
              <select value={tempoBookingId} onChange={(e) => setTempoBookingId(e.target.value)} className={inputCls} disabled={!tempoId}>
                <option value="">No booking</option>
                {tempoBookingId && !tempoBookingsForVehicle.some((b) => b._id === tempoBookingId) && (
                  <option value={tempoBookingId}>{existing?.tempoBookingId?.bookingId ? `#${existing.tempoBookingId.bookingId}` : "Selected booking"}</option>
                )}
                {tempoBookingsForVehicle.map((b) => (
                  <option key={b._id} value={b._id}>
                    #{b.bookingId} · {b.userId?.name ?? "—"} · {fmtDate(b.startTime)} – {fmtDate(b.endTime)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className="sm:col-span-2">
          <label className={labelCls}>Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={2000}
            placeholder="What happened, which parts, who reported it…" className={inputCls} />
        </div>
        {type === "challan" && (
          <div>
            <label className={labelCls}>Challan Number</label>
            <input value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} className={inputCls} placeholder="e.g. DL123456789" />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-[#4A4A6A] sm:col-span-2">
          <input type="checkbox" checked={companyLiability} onChange={(e) => setCompanyLiability(e.target.checked)} className="accent-[#E8540A]" />
          Company liability — no customer will be asked to pay
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 space-y-4">
        <h2 className="font-bold text-[#0F0F1A]">Cost</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Estimated Cost (₹)</label>
            <input type="number" min={0} value={estimatedCost} onChange={(e) => setEstimatedCost(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Actual Cost (₹)</label>
            <input type="number" min={0} value={actualCost} onChange={(e) => setActualCost(e.target.value)} className={inputCls}
              placeholder={repairIds.length ? `From repair bills: ${rupees(repairTotal)}` : "Leave blank until the bill is known"} />
          </div>
          <div>
            <label className={labelCls}>Charged to Customer (₹)</label>
            <input type="number" min={0} value={customerCharged} onChange={(e) => setCustomerCharged(e.target.value)} className={inputCls}
              disabled={!!autoRecord && existing?.source === "closing_bill"} />
          </div>
        </div>

        {vehicleType === "car" && carId && (
          <div>
            <label className={labelCls}>Repair bills for this car (from Car Maintenance)</label>
            {repairs.length === 0 ? (
              <p className="text-sm text-[#9090A8]">No maintenance entries for this car yet.</p>
            ) : (
              <div className="border border-[#E4E5EF] rounded-xl divide-y divide-[#E4E5EF] max-h-56 overflow-y-auto">
                {repairs.map((r) => (
                  <label key={r._id} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-[#F8F9FC] cursor-pointer">
                    <input type="checkbox" className="accent-[#E8540A]" checked={repairIds.includes(r._id)}
                      onChange={(e) => setRepairIds((ids) => e.target.checked ? [...ids, r._id] : ids.filter((x) => x !== r._id))} />
                    <span className="flex-1 text-[#0F0F1A]">{r.category}{r.remark ? ` — ${r.remark}` : ""}</span>
                    <span className="text-[#9090A8] text-xs">{fmtDate(r.date)}</span>
                    <span className="font-semibold text-[#0F0F1A] w-24 text-right">{rupees(r.amount)}</span>
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs text-[#9090A8] mt-1.5">Linked bills become the actual cost unless you type one above.</p>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 space-y-3">
        <h2 className="font-bold text-[#0F0F1A]">Photos & Documents</h2>
        <label className="flex items-center justify-center gap-2 border-2 border-dashed border-[#E4E5EF] rounded-xl py-6 text-sm text-[#4A4A6A] cursor-pointer hover:border-[#E8540A]">
          <Upload size={16} /> Add files (images, PDF — up to 10)
          <input type="file" multiple accept="image/*,application/pdf" className="hidden"
            onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files || [])].slice(0, 10))} />
        </label>
        {files.length > 0 && (
          <ul className="space-y-1">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between text-sm text-[#4A4A6A] bg-[#F8F9FC] rounded-lg px-3 py-1.5">
                <span className="truncate">{f.name}</span>
                <button type="button" onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} className="text-[#9090A8] hover:text-[#B91C1C]">
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex justify-end gap-3">
        <Link href={existing ? `/admin/losses/${existing._id}` : "/admin/losses/register"}
          className="px-5 py-2.5 rounded-xl border border-[#E4E5EF] text-sm font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">Cancel</Link>
        <button type="submit" disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#E8540A] text-white text-sm font-bold hover:bg-[#d14a08] disabled:opacity-50 flex items-center gap-2">
          {saving && <Loader2 size={14} className="animate-spin" />} {existing ? "Save Changes" : "Create Loss Record"}
        </button>
      </div>
    </form>
  );
}
