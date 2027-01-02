import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Be_Vietnam_Pro } from "next/font/google";
import "@/styles/index.css";

const figures = Barlow_Condensed({
  weight: ["600", "700"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--font-figures",
});

const text = Be_Vietnam_Pro({
  weight: ["400", "500", "600"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--font-text",
});

export const metadata: Metadata = {
  title: "Blinker",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0d12",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${figures.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
