import { API_BASE } from "@/lib/api";

// Calls for the customer's approval page. No login: the unguessable link token is the credential.
export type AgreementReview = {
  agreementNo: string; customerName: string; mobileMasked: string; canOtp: boolean;
  company: { name: string; phone?: string; email?: string };
  booking: { bookingId: string; car: string; registrationNo: string; startTime: string; endTime: string; duration: string; pickupLocation: string; doorstepDelivery: boolean };
  charges: { rent: number; gst: number; doorstep: number; securityDeposit: number; total: number; paid: number; balance: number };
  consentText: string; approved: boolean; approvedAt?: string; downloadUrl?: string; expiresAt?: string;
};
export type ApiFail = { status: number; code?: string; message: string };

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: ApiFail }> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false) return { ok: false, error: { status: res.status, code: body.code, message: body.message || "Something went wrong. Please try again." } };
    return { ok: true, data: body.data as T };
  } catch {
    return { ok: false, error: { status: 0, message: "No connection. Please check your internet and try again." } };
  }
}

export const agreementPublic = {
  review: (token: string) => call<AgreementReview>(`/api/agreements/review/${token}`),
  sendOtp: (token: string) => call<{ sentTo: string }>(`/api/agreements/review/${token}/otp`, { method: "POST", body: "{}" }),
  approve: (token: string, otp: string, consent: boolean) =>
    call<{ approved: boolean; approvedAt: string; downloadUrl: string }>(`/api/agreements/review/${token}/approve`, { method: "POST", body: JSON.stringify({ otp, consent }) }),
  pdfUrl: (token: string) => `${API_BASE}/api/agreements/review/${token}/pdf`,
};
