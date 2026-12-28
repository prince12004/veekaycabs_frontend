import type { Metadata } from "next";

// Private page opened from a WhatsApp link: keep it out of search engines.
export const metadata: Metadata = {
  title: "Review your rental agreement | Veekay Cabs",
  robots: { index: false, follow: false },
};

export default function AgreementLayout({ children }: { children: React.ReactNode }) {
  return children;
}
