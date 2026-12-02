"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import LossForm from "@/components/admin/LossForm";

function NewLoss() {
  const params = useSearchParams();
  return (
    <LossForm
      presetBookingId={params.get("bookingId") || undefined}
      presetTempoBookingId={params.get("tempoBookingId") || undefined}
    />
  );
}

export default function NewLossPage() {
  return (
    <Suspense fallback={null}>
      <NewLoss />
    </Suspense>
  );
}
