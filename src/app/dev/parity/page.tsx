import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ParityCheck } from "@/features/dev/parity-check";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Kiểm tra chéo engine · Blinker",
  robots: { index: false, follow: false },
};

export default function ParityPage() {
  const open =
    process.env.NODE_ENV !== "production" || env.NEXT_PUBLIC_DEV_PAGES === "1";
  if (!open) notFound();
  return <ParityCheck />;
}
