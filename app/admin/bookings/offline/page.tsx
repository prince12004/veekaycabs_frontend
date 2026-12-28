"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Plus, Search, Download, Eye, QrCode, FileText, Phone,
  ChevronLeft, ChevronRight, X, IndianRupee, 
  Car, User, MapPin, Clock, Printer, Loader2, RefreshCw,
  Pencil, Check, Trash2, Truck, Percent, Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { bookingsApi, adminCarsApi } from "@/lib/api";
import toast from "react-hot-toast";
import Link from "next/link";
import { isSuperAdmin } from "@/lib/adminPermissions";
import BookedBySelect from "@/components/admin/BookedBySelect";
import CustomerRiskBanner from "@/components/admin/CustomerRiskBanner";
import CustomerDocsSection from "@/components/admin/CustomerDocsSection";
import AdminDateTimePicker from "@/components/admin/AdminDateTimePicker";

// ─── Types ────────────────────────────────────────────────────────────────────
interface BookingRow {
  _id: string;
  bookingId: string;
  userId?: { name: string; mobile: string };
  carId?: { _id: string; name: string; registrationNo: string };
  cityId?: { name: string };
  startTime: string;
  endTime: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  securityDeposit: number;
  paymentMode: string;
  status: string;
  isOffline: boolean;
  challanDetails?: string;
  bookedBy?: string;
  createdAt: string;
  doorstepDelivery?: boolean;
  deliveryAddress?: string;
  doorstepCharge?: number;
}

interface CarOption {
  _id: string; name: string; registrationNo: string;
  regularPrice: number; weekendPrice: number; securityDeposit: number;
  doorstepDeliveryCharge?: number;
}

interface OfflineForm {
  name: string; mobile: string; email: string;
  bookedBy: string;
  carId: string;
  pickupLocation: string;
  startTime: string; endTime: string;
  hourlyRate: string;
  bookingFare: string;
  securityDeposit: string;
  gstPercent: string;
  doorstepDelivery: boolean;
  deliveryAddress: string;
  doorstepCharge: string;
  amountPaid: string;
  paymentMode: string;
  notes: string;
}

const emptyForm: OfflineForm = {
  name: "", mobile: "", email: "",
  bookedBy: "",
  carId: "", pickupLocation: "",
  startTime: "", endTime: "",
  hourlyRate: "",
  bookingFare: "",
  securityDeposit: "",
  gstPercent: "",
  doorstepDelivery: false,
  deliveryAddress: "",
  doorstepCharge: "",
  amountPaid: "0",
  paymentMode: "offline_cash",
  notes: "",
};

// Hours between two datetime-local strings, or null if either is missing/invalid.
const hoursBetween = (startTime: string, endTime: string) => {
  if (!startTime || !endTime) return null;
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return null;
  return Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60));
};

// Suggests rent/security from the selected car + trip duration, mirroring the
// server's own default calculation — the admin can still overwrite either
// field before submitting (e.g. a negotiated rate, or security actually
// collected differing from the car's listed deposit). This only ever writes
// to the booking's own fields — it never touches the car's listed price, so
// the website's regular listing is never affected by a booking-time override.
const suggestPricing = (car: CarOption | undefined, startTime: string, endTime: string) => {
  if (!car) return null;
  // The rate should show as soon as a car is picked, even before valid
  // pickup/return dates exist — only the Rent total needs a real duration.
  const isWeekend = startTime && !isNaN(new Date(startTime).getTime()) && [0, 6].includes(new Date(startTime).getDay());
  const rate = isWeekend ? car.weekendPrice : car.regularPrice;
  const hours = hoursBetween(startTime, endTime);
  return {
    hourlyRate: String(rate),
    bookingFare: hours !== null ? String(hours * rate) : null,
    securityDeposit: String(car.securityDeposit ?? 0),
  };
};

const DEFAULT_DOORSTEP_CHARGE = 500;

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  active: { bg: "#DBEAFE", text: "#1E40AF" },
  confirmed: { bg: "#EDE9FE", text: "#4C1D95" },
  completed: { bg: "#D1FAE5", text: "#065F46" },
  cancelled: { bg: "#FEE2E2", text: "#991B1B" },
  pending: { bg: "#FEF3C7", text: "#92400E" },
};

const fmtDT = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

const toLocalDT = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const inputCls = "w-full border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-4 py-2.5 text-sm text-[#0F0F1A] bg-white outline-none";

// ─── Bill Modal ───────────────────────────────────────────────────────────────
function BillModal({ booking, onClose }: { booking: BookingRow; onClose: () => void }) {
  const nights = Math.round((new Date(booking.endTime).getTime() - new Date(booking.startTime).getTime()) / (1000 * 60 * 60 * 24));
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#E8540A] to-[#FF6B35] p-5 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold opacity-80 uppercase tracking-wider">Veekay Cabs — Booking Bill</p>
              <p className="font-black text-lg font-syne mt-0.5">#{booking.bookingId}</p>
            </div>
            <button onClick={onClose} className="bg-white/20 hover:bg-white/30 rounded-xl p-2 transition-colors"><X size={16} /></button>
          </div>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="col-span-2 bg-[#F8F9FC] rounded-xl p-3">
              <p className="text-[#9090A8] text-xs mb-0.5">Customer</p>
              <p className="font-bold text-[#0F0F1A]">{booking.userId?.name ?? "—"}</p>
              <p className="text-[#4A4A6A] text-xs">{booking.userId?.mobile ?? "—"}</p>
            </div>
            <div className="bg-[#F8F9FC] rounded-xl p-3">
              <p className="text-[#9090A8] text-xs mb-0.5">Car</p>
              <p className="font-semibold text-[#0F0F1A] text-sm">{booking.carId?.name ?? "—"}</p>
              <p className="text-[#4A4A6A] text-xs">{booking.carId?.registrationNo ?? "—"}</p>
            </div>
            <div className="bg-[#F8F9FC] rounded-xl p-3">
              <p className="text-[#9090A8] text-xs mb-0.5">Duration</p>
              <p className="font-semibold text-[#0F0F1A] text-sm">{nights} day{nights !== 1 ? "s" : ""}</p>
            </div>
            <div className="bg-[#F8F9FC] rounded-xl p-3">
              <p className="text-[#9090A8] text-xs mb-0.5">Pickup</p>
              <p className="font-semibold text-[#0F0F1A] text-sm">{fmtDT(booking.startTime)}</p>
            </div>
            <div className="bg-[#F8F9FC] rounded-xl p-3">
              <p className="text-[#9090A8] text-xs mb-0.5">Return</p>
              <p className="font-semibold text-[#0F0F1A] text-sm">{fmtDT(booking.endTime)}</p>
            </div>
          </div>
          <div className="border-t border-dashed border-[#E4E5EF] pt-3 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-[#4A4A6A]">Total Amount</span><span className="font-bold">₹{booking.totalAmount?.toLocaleString("en-IN")}</span></div>
            <div className="flex justify-between"><span className="text-[#4A4A6A]">Amount Received</span><span className="font-bold text-[#10B981]">₹{booking.amountPaid?.toLocaleString("en-IN")}</span></div>
            {(booking.balanceDue ?? 0) > 0 && <div className="flex justify-between"><span className="text-[#4A4A6A]">Balance Due</span><span className="font-bold text-[#EF4444]">₹{booking.balanceDue?.toLocaleString("en-IN")}</span></div>}
            <div className="flex justify-between"><span className="text-[#4A4A6A]">Security Deposit</span><span className="font-bold">₹{booking.securityDeposit?.toLocaleString("en-IN")}</span></div>
          </div>
          <div className="bg-[#FFF3ED] rounded-xl p-3 text-xs text-[#4A4A6A]">
            <p className="font-semibold text-[#E8540A] mb-1">Terms & Conditions</p>
            <p>• Speed limit: 120 km/h • Security deposit refundable after inspection • Fuel at same level • Any damage chargeable extra</p>
          </div>
          <div className="flex gap-3 pt-1">
            <a href={`https://wa.me/${(booking.userId?.mobile ?? "").replace(/\D/g, "")}?text=Booking%20%23${booking.bookingId}%20confirmed.%20Car%3A%20${encodeURIComponent(booking.carId?.name ?? "")}%20(${booking.carId?.registrationNo ?? ""})%20Pickup%3A%20${encodeURIComponent(fmtDT(booking.startTime))}%20Total%3A%20Rs.${booking.totalAmount}%20-%20Veekay%20Cabs`}
              target="_blank" rel="noreferrer"
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-[#25D366] text-white font-bold text-sm">
              <Phone size={14} /> WhatsApp
            </a>
            <button onClick={() => window.print()} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-[#0F0F1A] text-white font-bold text-sm">
              <Printer size={14} /> Print Bill
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────
function EditModal({
  booking, onClose, onSaved,
}: { booking: BookingRow; onClose: () => void; onSaved: (updated: BookingRow) => void }) {
  const [form, setForm] = useState({
    startTime: toLocalDT(booking.startTime),
    endTime: toLocalDT(booking.endTime),
    totalAmount: String(booking.totalAmount ?? ""),
    amountPaid: String(booking.amountPaid ?? ""),
    paymentMode: booking.paymentMode ?? "offline_cash",
    notes: booking.challanDetails ?? "",
    doorstepDelivery: booking.doorstepDelivery ?? false,
    deliveryAddress: booking.deliveryAddress ?? "",
    doorstepCharge: String(booking.doorstepCharge ?? ""),
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (form.doorstepDelivery && !form.deliveryAddress.trim()) {
      toast.error("Delivery address is required for pickup & drop");
      return;
    }
    setSaving(true);
    try {
      const { data } = await bookingsApi.update(booking._id, {
        startTime: form.startTime ? new Date(form.startTime).toISOString() : undefined,
        endTime: form.endTime ? new Date(form.endTime).toISOString() : undefined,
        totalAmount: form.totalAmount ? Number(form.totalAmount) : undefined,
        amountPaid: form.amountPaid ? Number(form.amountPaid) : undefined,
        paymentMode: form.paymentMode,
        notes: form.notes,
        doorstepDelivery: form.doorstepDelivery,
        deliveryAddress: form.doorstepDelivery ? form.deliveryAddress : undefined,
        doorstepCharge: form.doorstepDelivery && form.doorstepCharge !== "" ? Number(form.doorstepCharge) : undefined,
      });
      toast.success("Booking updated");
      onSaved(data.data);
      onClose();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to update booking");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4 overflow-y-auto">
      <div className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl my-4">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-bold font-syne text-[#0F0F1A] text-lg">Edit Booking</h3>
            <p className="text-[#9090A8] text-xs mt-0.5">#{booking.bookingId} · {booking.userId?.name}</p>
          </div>
          <button onClick={onClose} className="text-[#9090A8] hover:text-[#0F0F1A]"><X size={20} /></button>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Pickup Date & Time</label>
              <AdminDateTimePicker value={form.startTime} onChange={v => setForm(f => ({ ...f, startTime: v }))} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Return Date & Time</label>
              <AdminDateTimePicker value={form.endTime} min={form.startTime || undefined} onChange={v => setForm(f => ({ ...f, endTime: v }))} />
            </div>
          </div>

          {/* Pickup & Drop (Doorstep Delivery) */}
          <div className="border-[1.5px] border-[#E4E5EF] rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Truck size={16} className="text-[#E8540A]" />
                <p className="text-sm font-semibold text-[#0F0F1A]">Pickup & Drop (Doorstep)</p>
              </div>
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, doorstepDelivery: !f.doorstepDelivery }))}
                className={cn("relative w-11 h-6 rounded-full transition-colors shrink-0", form.doorstepDelivery ? "bg-[#E8540A]" : "bg-[#E4E5EF]")}
              >
                <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", form.doorstepDelivery ? "left-5" : "left-0.5")} />
              </button>
            </div>
            {form.doorstepDelivery && (
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Delivery Address <span className="text-red-500">*</span></label>
                  <input value={form.deliveryAddress} onChange={e => setForm(f => ({ ...f, deliveryAddress: e.target.value }))}
                    placeholder="Full delivery address" className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Pickup & Drop Charge (₹)</label>
                  <input type="number" value={form.doorstepCharge} onChange={e => setForm(f => ({ ...f, doorstepCharge: e.target.value }))}
                    placeholder="0" min="0" className={inputCls} />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Total Amount (₹)</label>
              <input type="number" value={form.totalAmount} onChange={e => setForm(f => ({ ...f, totalAmount: e.target.value }))}
                className={inputCls} placeholder="0" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Amount Paid (₹)</label>
              <input type="number" value={form.amountPaid} onChange={e => setForm(f => ({ ...f, amountPaid: e.target.value }))}
                className={inputCls} placeholder="0" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Payment Mode</label>
            <select value={form.paymentMode} onChange={e => setForm(f => ({ ...f, paymentMode: e.target.value }))}
              className={inputCls}>
              <option value="offline_cash">Cash</option>
              <option value="offline_qr">UPI / QR</option>
              <option value="online">Online / Razorpay</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A4A6A] mb-1.5">Remarks / Notes</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={3}
              className={inputCls + " resize-none"} placeholder="Internal notes..." />
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border-2 border-[#E4E5EF] font-bold text-sm text-[#4A4A6A] hover:bg-[#F8F9FC]">
            Cancel
          </button>
          <button onClick={save} disabled={saving} className="flex-1 py-3 rounded-xl btn-gradient text-white font-bold text-sm disabled:opacity-60 flex items-center justify-center gap-2">
            {saving ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : <><Check size={14} /> Save Changes</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function OfflineBookingsPage() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [cars, setCars] = useState<CarOption[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState<OfflineForm>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [billFor, setBillFor] = useState<BookingRow | null>(null);
  const [editFor, setEditFor] = useState<BookingRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [canDeleteBooking, setCanDeleteBooking] = useState(false);
  const searchTimer = useRef<NodeJS.Timeout | null>(null);
  const selectedCar = cars.find(c => c._id === form.carId);

  // Payment proof for any amount collected at booking creation — required
  // whenever Amount Received > 0, same rule as the "Record Payment" flow.
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [paymentScreenshotPreview, setPaymentScreenshotPreview] = useState<string | null>(null);
  const paymentFileInputRef = useRef<HTMLInputElement | null>(null);

  const pickPaymentScreenshot = (file: File | null) => {
    setPaymentScreenshot(file);
    setPaymentScreenshotPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    });
  };

  useEffect(() => { setCanDeleteBooking(isSuperAdmin()); }, []);
  // Tracks the last auto-suggested rent/security so we only overwrite the
  // fields while the admin hasn't typed a custom value of their own.
  const autoRate = useRef<string | null>(null);
  const autoRent = useRef<string | null>(null);
  const autoSecurity = useRef<string | null>(null);
  const autoDoorstep = useRef<string | null>(null);

  // ── Fetch bookings ─────────────────────────────────────────────────────────
  const fetchBookings = useCallback((p = 1, s = "", status = "all") => {
    setLoading(true);
    const params: Record<string, string | number> = { page: p, limit: 20, isOffline: "true" };
    if (s) params.search = s;
    if (status !== "all") params.status = status;
    bookingsApi.getAll(params)
      .then(({ data }) => {
        setBookings(data.data || []);
        setTotal(data.total || 0);
        setTotalPages(data.pages || 1);
      })
      .catch(() => toast.error("Failed to load bookings"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchBookings(1, search, statusFilter); setPage(1); }, [statusFilter]);

  // ── Load cars for dropdown — refetched every time the modal opens, so a
  // car deactivated/activated elsewhere shows up without a page reload ──────
  useEffect(() => {
    if (!showAddForm) return;
    adminCarsApi.getAll({ limit: "all", isActive: "true" })
      .then(({ data }) => setCars(data.data || []))
      .catch(() => { });
  }, [showAddForm]);

  const handleSearch = (val: string) => {
    setSearch(val);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => { setPage(1); fetchBookings(1, val, statusFilter); }, 400);
  };

  const deleteBooking = async (b: BookingRow) => {
    if (!confirm(`Delete booking #${b.bookingId}? It'll disappear from all lists but the record is kept, not erased.`)) return;
    setDeletingId(b._id);
    try {
      await bookingsApi.remove(b._id);
      toast.success("Booking deleted");
      fetchBookings(page, search, statusFilter);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to delete booking");
    } finally {
      setDeletingId(null);
    }
  };

  // ── Suggest rate/rent/security whenever car or dates change ────────────────
  // Only ever writes to this booking's own fields (hourlyRate, bookingFare) —
  // it never calls an API to update the car itself, so a rate override here
  // has no effect on the car's listed price shown on the public website.
  useEffect(() => {
    const car = cars.find(c => c._id === form.carId);
    const suggestion = suggestPricing(car, form.startTime, form.endTime);
    if (!suggestion) return;
    const hours = hoursBetween(form.startTime, form.endTime);
    setForm(prev => {
      // Keep the admin's own custom rate across a date change instead of
      // silently reverting to the car's listed weekday/weekend rate.
      const rate = (prev.hourlyRate === "" || prev.hourlyRate === autoRate.current) ? suggestion.hourlyRate : prev.hourlyRate;
      const rateFare = hours !== null ? String(hours * Number(rate)) : null;
      const canAutoFillFare = rateFare !== null && (prev.bookingFare === "" || prev.bookingFare === autoRent.current);
      return {
        ...prev,
        hourlyRate: rate,
        bookingFare: canAutoFillFare ? rateFare : prev.bookingFare,
        securityDeposit: (prev.securityDeposit === "" || prev.securityDeposit === autoSecurity.current) ? suggestion.securityDeposit : prev.securityDeposit,
      };
    });
    autoRate.current = suggestion.hourlyRate;
    autoRent.current = suggestion.bookingFare;
    autoSecurity.current = suggestion.securityDeposit;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.carId, form.startTime, form.endTime, cars]);

  // Admin editing the rate directly recalculates Rent (hours × rate) right
  // away — this only changes this booking's fare, not the car's listed price.
  const handleRateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newRate = e.target.value;
    const hours = hoursBetween(form.startTime, form.endTime);
    setForm(prev => {
      const bookingFare = hours !== null && newRate !== "" ? String(hours * Number(newRate)) : prev.bookingFare;
      return { ...prev, hourlyRate: newRate, bookingFare };
    });
    if (hours !== null && newRate !== "") autoRent.current = String(hours * Number(newRate));
  };

  // ── Suggest pickup & drop charge whenever it's toggled on or the car changes ─
  useEffect(() => {
    if (!form.doorstepDelivery) return;
    const car = cars.find(c => c._id === form.carId);
    const suggested = String(car?.doorstepDeliveryCharge ?? DEFAULT_DOORSTEP_CHARGE);
    setForm(prev => ({
      ...prev,
      doorstepCharge: (prev.doorstepCharge === "" || prev.doorstepCharge === autoDoorstep.current) ? suggested : prev.doorstepCharge,
    }));
    autoDoorstep.current = suggested;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.doorstepDelivery, form.carId, cars]);

  // ── Create offline booking ─────────────────────────────────────────────────
  const [kyc, setKyc] = useState<{ ready: boolean; userId?: string }>({ ready: false });
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kyc.ready) {
      toast.error("Add the customer's Aadhaar (front and back) and Driving Licence (front) first");
      return;
    }
    if (!form.carId || !form.startTime || !form.endTime || !form.mobile) {
      toast.error("Car, mobile, pickup & return date are required");
      return;
    }
    if (form.doorstepDelivery && !form.deliveryAddress.trim()) {
      toast.error("Delivery address is required for pickup & drop");
      return;
    }
    if (Number(form.amountPaid) > 0 && !paymentScreenshot) {
      toast.error("Upload a payment screenshot for the amount received");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      const append = (key: string, value: unknown) => {
        if (value !== undefined && value !== null && value !== "") fd.append(key, String(value));
      };
      append("mobile", form.mobile);
      append("userId", kyc.userId);
      append("name", form.name || `Walk-in ${form.mobile.slice(-4)}`);
      append("bookedBy", form.bookedBy);
      append("carId", form.carId);
      append("pickupLocation", form.pickupLocation || "Admin Office");
      append("startTime", new Date(form.startTime).toISOString());
      append("endTime", new Date(form.endTime).toISOString());
      append("bookingFare", form.bookingFare !== "" ? Number(form.bookingFare) : undefined);
      append("securityDeposit", form.securityDeposit !== "" ? Number(form.securityDeposit) : undefined);
      append("gstPercent", form.gstPercent !== "" ? Number(form.gstPercent) : undefined);
      // FormData only carries strings — send "true" only when actually on,
      // and omit it otherwise, so the server's own default (false) applies
      // instead of it seeing the truthy string "false".
      if (form.doorstepDelivery) fd.append("doorstepDelivery", "true");
      if (form.doorstepDelivery) append("deliveryAddress", form.deliveryAddress);
      if (form.doorstepDelivery) append("doorstepCharge", form.doorstepCharge !== "" ? Number(form.doorstepCharge) : undefined);
      fd.append("amountPaid", String(Number(form.amountPaid) || 0));
      append("paymentMode", form.paymentMode);
      append("notes", form.notes);
      if (paymentScreenshot) fd.append("screenshot", paymentScreenshot);

      await bookingsApi.createOffline(fd);
      toast.success("Offline booking created");
      setForm(emptyForm);
      pickPaymentScreenshot(null);
      setShowAddForm(false);
      fetchBookings(1, search, statusFilter);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to create booking");
    } finally {
      setSubmitting(false);
    }
  };

  const update = (f: keyof OfflineForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [f]: e.target.value }));

  const activeCount = bookings.filter(b => b.status === "active" || b.status === "confirmed").length;

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#0F0F1A] font-syne">Offline Bookings</h1>
          <p className="text-[#9090A8] text-sm">{total} offline bookings · {activeCount} active · live from database</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => fetchBookings(page, search, statusFilter)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E5EF] text-xs font-semibold text-[#4A4A6A] hover:bg-[#F8F9FC]">
            <RefreshCw size={12} /> Refresh
          </button>
          <button onClick={() => setShowAddForm(true)}
            className="flex items-center gap-2 btn-gradient px-5 py-2.5 rounded-xl text-white font-bold text-sm">
            <Plus size={16} /> Add Offline Booking
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
          <input value={search} onChange={e => handleSearch(e.target.value)} placeholder="Search customer, car, booking ID..."
            className="w-full pl-9 pr-4 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm focus:border-[#E8540A] outline-none" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="border-[1.5px] border-[#E4E5EF] rounded-xl px-3 py-2.5 text-sm focus:border-[#E8540A] outline-none bg-white">
          {["all", "confirmed", "active", "completed", "cancelled"].map(s =>
            <option key={s} value={s}>{s === "all" ? "All Status" : s.charAt(0).toUpperCase() + s.slice(1)}</option>
          )}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E4E5EF] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-[#9090A8]">
            <Loader2 size={20} className="animate-spin" /> Loading from database...
          </div>
        ) : bookings.length === 0 ? (
          <div className="text-center py-16 text-[#9090A8]">
            <p className="font-semibold">No offline bookings found</p>
            <p className="text-xs mt-1">Create your first offline booking using the button above</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E4E5EF]">
                  {["ID", "Customer", "Car", "Period", "Amount", "Received", "Deposit", "Status", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-[#9090A8] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookings.map((b, i) => {
                  const s = STATUS_COLORS[b.status] ?? STATUS_COLORS.pending;
                  const balance = b.balanceDue ?? (b.totalAmount - b.amountPaid);
                  return (
                    <tr key={b._id} className={cn("border-b border-[#E4E5EF] hover:bg-[#FFF3ED] transition-colors", i % 2 === 1 ? "bg-[#F8F9FC]/50" : "")}>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#4A4A6A] font-bold whitespace-nowrap">
                        #{b.bookingId || b._id.slice(-6).toUpperCase()}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0F0F1A] text-sm">{b.userId?.name ?? "—"}</p>
                        <p className="text-[#9090A8] text-xs">{b.userId?.mobile ?? "—"}</p>
                        {b.bookedBy ? <p className="text-[#4A4A6A] text-[10px] mt-1">Booked by: {b.bookedBy}</p> : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#0F0F1A] text-sm">{b.carId?.name ?? "—"}</p>
                        <p className="text-[#9090A8] text-xs">{b.carId?.registrationNo ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="text-xs text-[#4A4A6A]">{fmtDate(b.startTime)} → {fmtDate(b.endTime)}</p>
                      </td>
                      <td className="px-4 py-3.5 font-bold text-[#0F0F1A] text-sm whitespace-nowrap">₹{b.totalAmount?.toLocaleString("en-IN")}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={cn("text-xs font-bold", balance > 0 ? "text-[#F59E0B]" : "text-[#10B981]")}>
                          ₹{b.amountPaid?.toLocaleString("en-IN")}
                        </span>
                        {balance > 0 && <p className="text-[10px] text-[#EF4444]">Due: ₹{balance?.toLocaleString("en-IN")}</p>}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="text-xs font-bold text-[#F59E0B]">₹{b.securityDeposit?.toLocaleString("en-IN")}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full capitalize" style={{ backgroundColor: s.bg, color: s.text }}>
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-1.5">
                          <button onClick={() => setBillFor(b)} title="Generate Bill"
                            className="w-8 h-8 rounded-lg bg-[#FEF3C7] text-[#92400E] hover:bg-[#F59E0B] hover:text-white transition-colors flex items-center justify-center">
                            <FileText size={13} />
                          </button>
                          <button onClick={() => setEditFor(b)} title="Edit Booking"
                            className="w-8 h-8 rounded-lg bg-[#EDE9FE] text-[#7C3AED] hover:bg-[#7C3AED] hover:text-white transition-colors flex items-center justify-center">
                            <Pencil size={13} />
                          </button>
                          <Link href={`/admin/bookings/${b._id}`} title="View Details"
                            className="w-8 h-8 rounded-lg bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition-colors flex items-center justify-center">
                            <Eye size={13} />
                          </Link>
                          {canDeleteBooking && (
                            <button onClick={() => deleteBooking(b)} disabled={deletingId === b._id} title="Delete"
                              className="w-8 h-8 rounded-lg bg-[#FEE2E2] text-[#991B1B] hover:bg-[#EF4444] hover:text-white transition-colors flex items-center justify-center disabled:opacity-50">
                              {deletingId === b._id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-[#E4E5EF]">
            <p className="text-[#9090A8] text-sm">Showing {bookings.length} of {total} bookings</p>
            <div className="flex gap-2">
              <button onClick={() => { const p = page - 1; setPage(p); fetchBookings(p, search, statusFilter); }} disabled={page === 1}
                className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] transition-colors disabled:opacity-40">
                <ChevronLeft size={16} />
              </button>
              <span className="w-9 h-9 rounded-xl bg-[#E8540A] text-white font-bold text-sm flex items-center justify-center">{page}</span>
              <button onClick={() => { const p = page + 1; setPage(p); fetchBookings(p, search, statusFilter); }} disabled={page === totalPages}
                className="w-9 h-9 rounded-xl border border-[#E4E5EF] flex items-center justify-center hover:border-[#E8540A] hover:text-[#E8540A] transition-colors disabled:opacity-40">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Add Offline Booking Modal ──────────────────────────────────────────── */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-start justify-center px-4 py-8 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl my-auto">
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#E4E5EF]">
              <h3 className="font-black font-syne text-[#0F0F1A] text-lg">Add Offline Booking</h3>
              <button onClick={() => { setShowAddForm(false); setForm(emptyForm); pickPaymentScreenshot(null); }} className="text-[#9090A8] hover:text-[#0F0F1A]"><X size={20} /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Customer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Customer Name</label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                    <input value={form.name} onChange={update("name")} placeholder="Full name" className={inputCls + " pl-9"} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Mobile <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                    <input value={form.mobile} onChange={update("mobile")} required placeholder="10-digit mobile" className={inputCls + " pl-9"} />
                  </div>
                  <div className="mt-2"><CustomerRiskBanner mobile={form.mobile} /></div>
                </div>
                <div className="sm:col-span-2"><CustomerDocsSection mobile={form.mobile} name={form.name} onState={setKyc} /></div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Team Member</label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                    <BookedBySelect value={form.bookedBy} onChange={(bookedBy) => setForm(f => ({ ...f, bookedBy }))} className={inputCls + " pl-9"} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Pickup Location</label>
                  <div className="relative">
                    <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                    <input value={form.pickupLocation} onChange={update("pickupLocation")} placeholder="Pickup location / address" className={inputCls + " pl-9"} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Select Car <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Car size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                    <select value={form.carId} onChange={update("carId")} required className={inputCls + " pl-9"}>
                      <option value="">-- Select Car --</option>
                      {cars.map(c => (
                        <option key={c._id} value={c._id}>
                          {c.name} — {c.registrationNo} (₹{c.regularPrice}/hr)
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedCar && (
                    <p className="text-[#9090A8] text-xs mt-1.5">
                      Listed rate: ₹{selectedCar.regularPrice}/hr (weekend ₹{selectedCar.weekendPrice}/hr)
                    </p>
                  )}
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Pickup Date & Time <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <AdminDateTimePicker value={form.startTime} onChange={v => setForm(f => ({ ...f, startTime: v, endTime: f.endTime && v && f.endTime < v ? "" : f.endTime }))} placeholder="Select pickup" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Return Date & Time <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <AdminDateTimePicker value={form.endTime} min={form.startTime || undefined} icon={<Clock size={14} />} placeholder="Select return"
                      shortcuts={[{ label: "+6 hours", hours: 6 }, { label: "+12 hours", hours: 12 }, { label: "+1 day", hours: 24 }, { label: "+2 days", hours: 48 }, { label: "+1 week", hours: 168 }]}
                      onChange={v => setForm(f => ({ ...f, endTime: v }))} />
                  </div>
                </div>
              </div>

              {/* Pickup & Drop (Doorstep Delivery) */}
              <div className="border-[1.5px] border-[#E4E5EF] rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Truck size={16} className="text-[#E8540A]" />
                    <div>
                      <p className="text-sm font-semibold text-[#0F0F1A]">Pickup & Drop (Doorstep)</p>
                      <p className="text-[#9090A8] text-xs">Deliver the car to the customer instead of office pickup</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, doorstepDelivery: !f.doorstepDelivery }))}
                    className={cn("relative w-11 h-6 rounded-full transition-colors shrink-0", form.doorstepDelivery ? "bg-[#E8540A]" : "bg-[#E4E5EF]")}
                  >
                    <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", form.doorstepDelivery ? "left-5" : "left-0.5")} />
                  </button>
                </div>
                {form.doorstepDelivery && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Delivery Address <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                        <input value={form.deliveryAddress} onChange={update("deliveryAddress")} placeholder="Full delivery address" className={inputCls + " pl-9"} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Pickup & Drop Charge (₹)</label>
                      <div className="relative">
                        <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                        <input type="number" value={form.doorstepCharge} onChange={update("doorstepCharge")} placeholder="0" min="0" className={inputCls + " pl-9"} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Rate, Rent & Security — auto-filled from the selected car + duration, editable.
                  These only ever write to this booking's own fields — changing the rate
                  here never updates the car's listed price on the public website. */}
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Rate (₹/hr)</label>
                    <div className="relative">
                      <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                      <input type="number" value={form.hourlyRate} onChange={handleRateChange} placeholder="0" min="0" className={inputCls + " pl-9"} />
                    </div>
                    <p className="text-[10px] text-[#9090A8] mt-1">Changing this recalculates Rent — only for this booking.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Rent (₹)</label>
                    <div className="relative">
                      <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                      <input type="number" value={form.bookingFare} onChange={update("bookingFare")} placeholder="0" min="0" className={inputCls + " pl-9"} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Security Deposit (₹)</label>
                    <div className="relative">
                      <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                      <input type="number" value={form.securityDeposit} onChange={update("securityDeposit")} placeholder="0" min="0" className={inputCls + " pl-9"} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">GST % (optional)</label>
                    <div className="relative">
                      <Percent size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                      <input type="number" value={form.gstPercent} onChange={update("gstPercent")} placeholder="0" min="0" max="100" className={inputCls + " pl-9"} />
                    </div>
                    {form.gstPercent !== "" && Number(form.gstPercent) > 0 && form.bookingFare !== "" && (
                      <p className="text-[10px] text-[#9090A8] mt-1">
                        ≈ ₹{Math.round(Number(form.bookingFare) * (Number(form.gstPercent) / 100)).toLocaleString("en-IN")} GST on this rent
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-[#9090A8] mt-1.5">
                  Rent & security auto-fill from the selected car &amp; duration — edit if the actual amount collected is different.
                  GST is off by default; set a % only if this booking needs a GST-inclusive invoice.
                </p>
              </div>

              {/* Payment */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Amount Received (₹)</label>
                  <div className="relative">
                    <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9090A8]" />
                    <input type="number" value={form.amountPaid} onChange={update("amountPaid")} placeholder="0" min="0" className={inputCls + " pl-9"} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Payment Mode</label>
                  <select value={form.paymentMode} onChange={update("paymentMode")} className={inputCls}>
                    <option value="offline_cash">Cash</option>
                    <option value="offline_qr">UPI / QR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">Notes / Remarks</label>
                  <input value={form.notes} onChange={update("notes")} placeholder="Internal notes..." className={inputCls} />
                </div>
              </div>

              {Number(form.amountPaid) > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A6A] uppercase tracking-wider mb-1.5">
                    Payment Screenshot <span className="text-red-500">*</span>
                  </label>
                  <input ref={paymentFileInputRef} type="file" accept="image/*,.pdf" className="hidden"
                    onChange={e => pickPaymentScreenshot(e.target.files?.[0] || null)} />
                  {paymentScreenshotPreview ? (
                    <div className="flex items-center gap-3 p-2 border-[1.5px] border-[#E4E5EF] rounded-xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={paymentScreenshotPreview} alt="Payment screenshot preview" className="w-14 h-14 rounded-lg object-cover border border-[#E4E5EF]" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#0F0F1A] truncate">{paymentScreenshot?.name}</p>
                        <button type="button" onClick={() => paymentFileInputRef.current?.click()} className="text-xs text-[#E8540A] font-semibold hover:underline">Change</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={() => paymentFileInputRef.current?.click()}
                      className="flex items-center gap-2 w-full px-3 py-2.5 border-2 border-dashed border-[#E4E5EF] rounded-xl text-xs text-[#9090A8] hover:border-[#E8540A] hover:text-[#E8540A] cursor-pointer transition-colors justify-center">
                      <Upload size={13} /> {paymentScreenshot ? paymentScreenshot.name : "Upload proof for the amount received"}
                    </button>
                  )}
                  <p className="text-[10px] text-[#9090A8] mt-1">Required whenever an amount is entered above — proof of payment for the customer's advance.</p>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => { setShowAddForm(false); setForm(emptyForm); pickPaymentScreenshot(null); }}
                  className="flex-1 py-3 rounded-xl border-2 border-[#E4E5EF] font-bold text-sm text-[#4A4A6A]">Cancel</button>
                <button type="submit" disabled={submitting}
                  className="flex-1 py-3 rounded-xl btn-gradient text-white font-bold text-sm disabled:opacity-60 flex items-center justify-center gap-2">
                  {submitting ? <><Loader2 size={14} className="animate-spin" /> Creating...</> : <><Check size={14} /> Create Booking</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bill Modal */}
      {billFor && <BillModal booking={billFor} onClose={() => setBillFor(null)} />}

      {/* Edit Modal */}
      {editFor && (
        <EditModal
          booking={editFor}
          onClose={() => setEditFor(null)}
          onSaved={(updated) => {
            setBookings(prev => prev.map(b => b._id === updated._id ? updated : b));
            setEditFor(null);
          }}
        />
      )}
    </div>
  );
}
