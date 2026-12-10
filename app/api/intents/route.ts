import { NextResponse } from "next/server";
import { z } from "zod";
import { intentService } from "@/intents/service";
import { intentStore } from "@/intents/store";

export const dynamic = "force-dynamic";

const Body = z.object({
  qrString: z.string().min(1).optional(),
  bankAccount: z.string().min(1).optional(),
  bankCode: z.string().optional(),
  bankCountry: z.string().min(2).max(2).optional(),
  bankName: z.string().optional(),
  skipGaianSettlement: z.boolean().optional(),
  amountFiat: z.number().positive(),
  fiatCurrency: z.string().min(2).max(8).default("VND"),
  idempotencyKey: z.string().min(1),
  ttlSeconds: z.number().int().min(5).max(86400).optional(),
});

/** POST /api/intents — create a guarded intent (idempotent by idempotencyKey). */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION", message: parsed.error.issues.map((i) => i.message).join("; ") } }, { status: 400 });
  }
  const { qrString, bankAccount, bankCode, bankCountry, bankName, skipGaianSettlement, amountFiat, fiatCurrency, idempotencyKey, ttlSeconds } = parsed.data;
  if (!qrString && !bankAccount) {
    return NextResponse.json({ error: { code: "VALIDATION", message: "qrString or bankAccount required" } }, { status: 400 });
  }
  try {
    const stored = await intentService.createGuardedIntent({
      qrString, bankAccount, bankCode, bankCountry, bankName, skipGaianSettlement, amountFiat, fiatCurrency, idempotencyKey, ttlSeconds,
    });
    return NextResponse.json({
      intent: stored.intent,
      quote: stored.quote ?? null,
      escrow: stored.escrow ?? null,
      ratePin: stored.ratePin ?? null,
      fixtures: stored.fixtures ?? [],
      verifyUrl: `/verify/${stored.intent.id}`,
    }, { status: 201 });
  } catch (e) {
    console.error(JSON.stringify({ api: "createIntent", error: String(e) }));
    return NextResponse.json({ error: { code: "INTENT_CREATE_FAILED", message: e instanceof Error ? e.message : String(e) } }, { status: 502 });
  }
}

/** GET /api/intents — list stored intents (demo ledger). */
export async function GET() {
  await intentStore.hydrate();
  return NextResponse.json({ intents: intentStore.list().map((s) => s.intent) });
}
