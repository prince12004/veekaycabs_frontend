"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import LossForm from "@/components/admin/LossForm";
import { lossesApi } from "@/lib/api";
import type { LossRecord } from "@/lib/losses";

export default function EditLossPage() {
  const { id } = useParams<{ id: string }>();
  const [record, setRecord] = useState<LossRecord | null>(null);

  useEffect(() => {
    lossesApi.get(id)
      .then(({ data }) => setRecord(data.data))
      .catch(() => toast.error("Failed to load loss record"));
  }, [id]);

  if (!record) {
    return (
      <div className="flex items-center justify-center gap-3 py-24 text-[#9090A8]">
        <Loader2 size={20} className="animate-spin" /> Loading…
      </div>
    );
  }
  return <LossForm existing={record} />;
}
