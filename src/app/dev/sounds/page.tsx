import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SoundBoard } from "@/features/dev/sound-board";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Bảng nghe thử · Blinker",
  robots: { index: false, follow: false },
};

export default function SoundsPage() {
  const open =
    process.env.NODE_ENV !== "production" || env.NEXT_PUBLIC_DEV_PAGES === "1";
  if (!open) notFound();
  return <SoundBoard />;
}
