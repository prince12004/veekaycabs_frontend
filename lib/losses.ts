// Shared types, labels and formatting for the admin Loss Management pages.

export type LossType = "damage" | "accident" | "challan" | "unpaid_dues" | "fuel_shortfall" | "theft" | "chargeback" | "other";
export type LossStatus = "open" | "recovering" | "recovered" | "partially_recovered" | "written_off";
export type RecoverySource = "deposit" | "customer" | "insurance" | "other";
export type RecoveryMode = "booking" | "upi" | "cash" | "bank" | "insurance" | "payment_link" | "other";

export interface LossRecovery {
  _id: string;
  amount: number;
  source: RecoverySource;
  mode: RecoveryMode;
  date: string;
  note?: string;
  screenshotUrl?: string;
  auto?: boolean;
  claimId?: string;
  paymentLinkId?: string;
  recordedBy?: { _id: string; name: string } | string;
}

export interface LossHistory {
  action: string;
  byName?: string;
  at: string;
  details?: string;
}

export interface LossRecord {
  _id: string;
  lossId: string;
  type: LossType;
  source: "manual" | "closing_bill" | "dent_detection" | "challan_check" | "razorpay_dispute";
  vehicleType?: "car" | "tempo";
  carId?: { _id: string; name: string; registrationNo: string };
  tempoId?: { _id: string; name: string; registrationNo: string };
  tempoBookingId?: { _id: string; bookingId: string; startTime: string; endTime: string; status: string };
  userId?: { _id: string; name: string; mobile: string; email?: string; isBlocked?: boolean };
  bookingId?: { _id: string; bookingId: string; startTime: string; endTime: string; status: string };
  cityId?: { _id: string; name: string };
  companyLiability?: boolean;
  incidentDate: string;
  description?: string;
  estimatedCost: number;
  actualCost?: number;
  actualCostFromBills?: boolean;
  customerCharged: number;
  maintenanceLogIds?: { _id: string; category: string; amount: number; date: string; remark?: string }[];
  recoveries: LossRecovery[];
  recoveredTotal: number;
  writeOff?: { amount: number; reason?: string; at?: string; by?: { name: string } | string };
  netLoss: number;
  outstanding: number;
  status: LossStatus;
  dispute?: { disputeId?: string; paymentId?: string; reasonCode?: string; respondBy?: string; phase?: string; status?: string };
  match?: ChallanMatch | null;
  challan?: { matchVerifiedAt?: string; matchVerifiedBy?: string; challanNumber?: string; challanDate?: string; offence?: string; location?: string; challanStatus?: string };
  mediaUrls?: string[];
  reminders?: { at: string; auto?: boolean; amount?: number; success?: boolean; error?: string; to?: "customer" | "booked_by"; recipientName?: string }[];
  // The team member who made the booking, and whether they can be messaged.
  bookedBy?: { name: string; onTeam: boolean; mobile: string };
  history?: LossHistory[];
  createdAt: string;
}

export const LOSS_TYPES: { value: LossType; label: string }[] = [
  { value: "damage", label: "Damage" },
  { value: "accident", label: "Accident" },
  { value: "challan", label: "Challan / Fine" },
  { value: "unpaid_dues", label: "Unpaid Dues" },
  { value: "fuel_shortfall", label: "Fuel Shortfall" },
  { value: "theft", label: "Theft" },
  { value: "chargeback", label: "Chargeback" },
  { value: "other", label: "Other" },
];

export const typeLabel = (t: string) => LOSS_TYPES.find((x) => x.value === t)?.label ?? t;

export const STATUS_META: Record<LossStatus, { label: string; color: string; bg: string }> = {
  open: { label: "Open", color: "#B91C1C", bg: "#FEE2E2" },
  recovering: { label: "Recovering", color: "#B45309", bg: "#FEF3C7" },
  recovered: { label: "Recovered", color: "#065F46", bg: "#D1FAE5" },
  partially_recovered: { label: "Partially Recovered", color: "#1E40AF", bg: "#DBEAFE" },
  written_off: { label: "Written Off", color: "#4A4A6A", bg: "#F1F2F7" },
};

export const SOURCE_LABEL: Record<string, string> = {
  manual: "Manual",
  closing_bill: "Closing Bill",
  dent_detection: "AI Dent Detection",
  challan_check: "Challan Check",
  razorpay_dispute: "Razorpay Dispute",
};

export const RECOVERY_SOURCES: { value: RecoverySource; label: string }[] = [
  { value: "customer", label: "Customer" },
  { value: "deposit", label: "Security Deposit" },
  { value: "insurance", label: "Insurance" },
  { value: "other", label: "Other" },
];

// How a recovery was paid, for display (includes the automatic modes).
export const recoveryModeLabel = (m: string) =>
  m === "booking" ? "Booking payments" : m === "payment_link" ? "Razorpay link" : RECOVERY_MODES.find((x) => x.value === m)?.label ?? m;

export const RECOVERY_MODES: { value: Exclude<RecoveryMode, "booking" | "payment_link">; label: string }[] = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank Transfer" },
  { value: "insurance", label: "Insurance Payout" },
  { value: "other", label: "Other" },
];

// The vehicle (car or Tempo Traveller) and booking a record is about.
export const vehicleOf = (r: Pick<LossRecord, "carId" | "tempoId">) => r.carId ?? r.tempoId;
export const bookingOf = (r: Pick<LossRecord, "bookingId" | "tempoBookingId">) => r.bookingId ?? r.tempoBookingId;
export const bookingHref = (r: Pick<LossRecord, "bookingId" | "tempoBookingId">) =>
  r.bookingId ? `/admin/bookings/${r.bookingId._id}` : r.tempoBookingId ? `/admin/tempo-admin/bookings/${r.tempoBookingId._id}` : null;

export type ClaimStatus = "filed" | "survey" | "approved" | "rejected" | "paid";
export const CLAIM_STATUS_META: Record<ClaimStatus, { label: string; color: string; bg: string }> = {
  filed: { label: "Filed", color: "#1E40AF", bg: "#DBEAFE" },
  survey: { label: "Survey", color: "#B45309", bg: "#FEF3C7" },
  approved: { label: "Approved", color: "#7C3AED", bg: "#EDE9FE" },
  rejected: { label: "Rejected", color: "#B91C1C", bg: "#FEE2E2" },
  paid: { label: "Paid", color: "#065F46", bg: "#D1FAE5" },
};
export interface InsuranceClaim {
  _id: string;
  lossRecordId: string | { _id: string; lossId: string; type: LossType; status: LossStatus; incidentDate: string; estimatedCost: number; actualCost?: number; outstanding: number };
  vehicleType?: "car" | "tempo";
  carId?: { _id: string; name: string; registrationNo: string };
  tempoId?: { _id: string; name: string; registrationNo: string };
  claimNumber?: string;
  insurer?: string;
  policyNumber?: string;
  surveyorName?: string;
  surveyorPhone?: string;
  filedDate?: string;
  claimedAmount?: number;
  approvedAmount?: number;
  paidAmount?: number;
  paidDate?: string;
  status: ClaimStatus;
  rejectionReason?: string;
  notes?: string;
  documents?: string[];
  history?: LossHistory[];
}

export type PaymentLinkStatus = "created" | "paid" | "expired" | "cancelled";
export interface PaymentLinkRow {
  _id: string;
  target: "booking" | "tempo_booking" | "loss" | "none";
  bookingId?: { _id: string; bookingId: string } | null;
  tempoBookingId?: { _id: string; bookingId: string } | null;
  lossRecordId?: { _id: string; lossId: string; type: LossType } | null;
  customerName?: string;
  customerMobile?: string;
  amount: number;
  amountPaid?: number;
  purpose: string;
  link?: string;
  status: PaymentLinkStatus;
  expiresAt?: string;
  paidAt?: string;
  createdAt: string;
  createdBy?: { name?: string };
}
export const LINK_STATUS_META: Record<PaymentLinkStatus, { label: string; color: string; bg: string }> = {
  created: { label: "Pending", color: "#92400E", bg: "#FEF3C7" },
  paid: { label: "Paid", color: "#065F46", bg: "#D1FAE5" },
  expired: { label: "Expired", color: "#991B1B", bg: "#FEE2E2" },
  cancelled: { label: "Cancelled", color: "#4A4A6A", bg: "#F1F2F7" },
};

const REMINDER_REASON: Record<string, string> = {
  damage: "vehicle damage",
  accident: "accident damage",
  challan: "a traffic challan",
  unpaid_dues: "pending dues",
  fuel_shortfall: "fuel shortfall",
  theft: "missing vehicle items",
  chargeback: "a disputed payment",
  other: "pending charges",
};

// The standard payment-reminder message for a loss record's customer.
export const reminderMessage = (r: LossRecord) => {
  const name = r.userId?.name?.trim();
  const booking = bookingOf(r);
  const reg = vehicleOf(r)?.registrationNo;
  const reason = `${REMINDER_REASON[r.type] ?? "pending charges"}${r.challan?.challanNumber ? ` (challan no. ${r.challan.challanNumber})` : ""}`;
  return [
    `Hello${name ? ` ${name}` : ""},`,
    "",
    `This is a reminder from Veekay Cabs. An amount of Rs. ${Math.round(r.outstanding || 0).toLocaleString("en-IN")} is pending` +
      `${booking ? ` against your booking #${booking.bookingId}${reg ? ` (${reg})` : ""}` : ""} towards ${reason}.`,
    "",
    "Please clear it at the earliest. Reply to this message if you need the payment link or have any questions.",
    "",
    "Thank you,",
    "Veekay Cabs",
  ].join("\n");
};

// Opens WhatsApp (app or web) on the customer's number with the reminder
// already typed in. Null when there's no usable mobile number.
export const whatsappReminderLink = (r: LossRecord) => {
  const mobile = r.userId?.mobile || "";
  if (mobile.startsWith("google_")) return null;
  const digits = mobile.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const phone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(reminderMessage(r))}`;
};

// How a challan was tied to a booking, and what makes that doubtful.
export interface ChallanMatch {
  challanTime: string; timeKnown: boolean; bookingCode: string; from: string; to: string; toIsActual: boolean;
  pickupRecordedAt: string | null; returnRecordedAt: string | null; warnings: string[];
}

// A challan pinned on a customer by date that nobody has confirmed yet: no
// reminders or payment links until someone has.
export const needsMatchCheck = (r: Pick<LossRecord, "source" | "companyLiability" | "userId" | "challan">) =>
  r.source === "challan_check" && !r.companyLiability && !!r.userId && !r.challan?.matchVerifiedAt;

// The internal follow-up note for the team member who made the booking.
export const staffReminderMessage = (r: LossRecord) => {
  const staff = r.bookedBy?.name?.trim();
  const booking = bookingOf(r);
  const reason = `${REMINDER_REASON[r.type] ?? "pending charges"}${r.challan?.challanNumber ? ` (challan no. ${r.challan.challanNumber})` : ""}`;
  return [
    `Hello${staff ? ` ${staff}` : ""},`,
    "",
    `Payment follow-up needed: ${r.userId?.name ?? "the customer"}${r.userId?.mobile ? ` (${r.userId.mobile})` : ""} has Rs. ${Math.round(r.outstanding || 0).toLocaleString("en-IN")} pending towards ${reason}${booking ? `. Booking reference: #${booking.bookingId}` : ""}.`,
    "",
    "Please follow up with the customer and update the record once it is collected.",
    "",
    "Veekay Cabs",
  ].join("\n");
};

// WhatsApp link to the Booked By team member with the follow-up already typed.
export const whatsappBookedByLink = (r: LossRecord) => {
  const digits = (r.bookedBy?.mobile || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(staffReminderMessage(r))}`;
};

export const rupees = (n?: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

export const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const lossCost = (r: Pick<LossRecord, "actualCost" | "estimatedCost">) =>
  r.actualCost !== undefined && r.actualCost !== null ? r.actualCost : r.estimatedCost || 0;

export const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

// "/uploads/x.jpg" (disk fallback) → absolute on the API host.
export const mediaUrl = (u: string) =>
  u.startsWith("http") ? u : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}${u}`;
