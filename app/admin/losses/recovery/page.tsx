"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RecoveryBoard from "@/components/admin/RecoveryBoard";

// Pending Collection by default; ?view=collected shows customers who have paid in full.
function Queue() {
  const view = useSearchParams().get("view") === "collected" ? "collected" : "pending";
  return <RecoveryBoard key={view} view={view} />;
}

export default function RecoveryQueuePage() {
  return (
    <Suspense fallback={null}>
      <Queue />
    </Suspense>
  );
}
