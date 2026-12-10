import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { intentStore } from "@/intents/store";
import { EscrowService } from "@/escrow/service";
import { expireIntents } from "@/intents/expiry";

export const dynamic = "force-dynamic";

/**
 * Expiry worker (Vercel Cron -> GET every 5 min, guarded by CRON_SECRET).
 * Refunds expired, non-settled intents exactly once via EscrowService.
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET ?? "";
  const auth = req.headers.get("authorization") ?? "";
  const url = new URL(req.url);
  const provided = url.searchParams.get("secret") ?? "";
  const timingSafeEq = (a: string, b: string) =>
    a.length > 0 && b.length === a.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const ok = expected.length > 0 && (timingSafeEq(auth, `Bearer ${expected}`) || timingSafeEq(provided, expected));
  if (!ok) {
    return NextResponse.json({ error: "UNAUTHORIZED", message: "Missing/invalid cron secret" }, { status: 401 });
  }
  const escrow = new EscrowService();
  let payerRefundTo = "";
  try {
    const funder = await escrow.ensureDemoFunder();
    payerRefundTo = funder.publicKey;
  } catch {
    payerRefundTo = "";
  }
  if (!payerRefundTo) {
    return NextResponse.json({ checked: 0, refunded: [], skippedSettled: 0, errors: [{ intentId: "-", error: "NO_PAYER_FUNDER cannot refund without funder" }] });
  }
  const result = await expireIntents({ store: intentStore, escrow, payerRefundTo });
  return NextResponse.json({ ...result, time: new Date().toISOString() });
}
