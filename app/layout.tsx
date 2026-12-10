import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/design/fonts";

export const metadata: Metadata = {
  title: { default: "SettleGuard Kit", template: "%s · SettleGuard Kit" },
  description:
    "The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "SettleGuard Kit",
    description: "Escrow-guarded QR/bank settlement on Stellar — locked, pinned, provable, or refunded.",
    type: "website",
  },
  other: { "theme-color": "#F7F4EC" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
