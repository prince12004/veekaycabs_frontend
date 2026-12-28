"use client";

import { Suspense } from "react";
import RecoveryBoard from "@/components/admin/RecoveryBoard";

// Customers whose recovery was given up on. Super admins can move them back.
export default function WrittenOffPage() {
  return (
    <Suspense fallback={null}>
      <RecoveryBoard view="lost" />
    </Suspense>
  );
}
