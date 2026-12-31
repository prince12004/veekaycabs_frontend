"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RecoveryBoard from "@/components/admin/RecoveryBoard";
import RecoveryBookings from "@/components/admin/RecoveryBookings";

// Pending Collection by default; ?view=collected shows customers who have paid in full.
function Queue() {
  const v = useSearchParams().get("view");
  if (v === "bookings") return <RecoveryBookings />;
  const view = v === "collected" ? "collected" : "pending";
  return <RecoveryBoard key={view} view={view} />;
}

export default function RecoveryQueuePage() {
  return (
    <Suspense fallback={null}>
      <Queue />
    </Suspense>
  );
}
