import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Expiry worker entry (expanded in T11 with the real refund engine).
 * Guarded by CRON_SECRET: Vercel sends it as a Bearer token; local calls may
 * pass ?secret=. Fails closed when neither matches.
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET ?? "";
  const auth = req.headers.get("authorization") ?? "";
  const url = new URL(req.url);
  const provided = url.searchParams.get("secret") ?? "";
  const ok = expected.length > 0 && (auth === `Bearer ${expected}` || provided === expected);
  if (!ok) {
    return NextResponse.json({ error: "UNAUTHORIZED", message: "Missing/invalid cron secret" }, { status: 401 });
  }
  return NextResponse.json({ checked: 0, refunded: 0, time: new Date().toISOString(), note: "Expiry engine wired in T11" });
}
