"use client";

import { useEffect, useState } from "react";
import { teamApi } from "@/lib/api";

// Same "__unassigned__" value the server and the All Bookings page use.
export const UNASSIGNED_BOOKED_BY = "__unassigned__";

// Team-member dropdown for filtering by who made the booking.
export default function BookedByFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    teamApi.getAll()
      .then(({ data }) => setNames((data.data || []).map((m: { name: string }) => m.name)))
      .catch(() => setNames([]));
  }, []);

  return (
    <select
      aria-label="Booked by"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="px-3 py-2.5 border-[1.5px] border-[#E4E5EF] rounded-xl text-sm text-[#4A4A6A] focus:border-[#E8540A] outline-none bg-white sm:w-56"
    >
      <option value="">All Team Members</option>
      <option value={UNASSIGNED_BOOKED_BY}>Not assigned</option>
      {value && value !== UNASSIGNED_BOOKED_BY && !names.includes(value) && <option value={value}>{value}</option>}
      {names.map((n) => <option key={n} value={n}>{n}</option>)}
    </select>
  );
}
