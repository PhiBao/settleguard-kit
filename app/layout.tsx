import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SettleGuard Kit",
  description:
    "The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
