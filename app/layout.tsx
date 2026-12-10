import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/design/fonts";

export const metadata: Metadata = {
  title: "SettleGuard Kit",
  description:
    "The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
