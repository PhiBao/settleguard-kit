import { NextResponse } from "next/server";
import { verifyGaianWebhookSignature, webhookTimestampFresh } from "@/gaian/gateway";
import { intentStore } from "@/intents/store";
import type { WebhookEvent } from "@/intents/contracts";

export const dynamic = "force-dynamic";

/**
 * Gaian webhook receiver.
 * Raw-body HMAC (`sha256=` over `${timestamp}.${rawBody}`) + replay window
 * (300s) + dedupe on X-Gaian-Delivery. Never 2xx-acks unverified/forged
 * deliveries. State transitions are applied by the intent engine (T12);
 * here we record the event and reflect status onto the stored quote.
 */
export async function POST(req: Request) {
  const secret = process.env.GAIAN_WEBHOOK_SECRET ?? "";
  const rawBody = await req.text();
  const timestamp = req.headers.get("x-gaian-timestamp") ?? "";
  const signature = req.headers.get("x-gaian-signature") ?? "";
  const delivery = req.headers.get("x-gaian-delivery") ?? "";
  const eventType = req.headers.get("x-gaian-event") ?? "unknown";
  const nowSec = Math.floor(Date.now() / 1000);

  if (!secret) {
    return NextResponse.json({ error: "WEBHOOK_NOT_CONFIGURED", message: "GAIAN_WEBHOOK_SECRET unset; refusing to ack" }, { status: 400 });
  }
  const tsSec = Number(timestamp);
  if (!Number.isFinite(tsSec) || !webhookTimestampFresh(tsSec, nowSec)) {
    return NextResponse.json({ error: "STALE_TIMESTAMP" }, { status: 401 });
  }
  if (!verifyGaianWebhookSignature({ secret, timestamp, rawBody, signatureHeader: signature })) {
    return NextResponse.json({ error: "BAD_SIGNATURE" }, { status: 401 });
  }
  if (!delivery) {
    return NextResponse.json({ error: "MISSING_DELIVERY_ID" }, { status: 400 });
  }
  await intentStore.hydrate();
  if (!(await intentStore.claimWebhookAsync(delivery))) {
    return NextResponse.json({ received: true, duplicate: true, delivery });
  }

  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(rawBody) as Record<string, unknown>; } catch { payload = {}; }
  const orderId = typeof payload.orderId === "string" ? payload.orderId : undefined;
  const statusLabel = typeof payload.statusLabel === "string" ? payload.statusLabel : undefined;

  let applied = false;
  if (orderId) {
    const stored = intentStore.findByOrderId(orderId);
    if (stored) {
      stored.quote = { ...(stored.quote ?? ({} as never)), orderStatusLabel: statusLabel, orderId } as never;
      await intentStore.persistStored(stored);
      applied = true;
    }
  }
  const ev: WebhookEvent = {
    id: delivery, provider: "gaian", signatureValid: true, timestampSec: tsSec,
    idempotencyKey: delivery, eventType, applied, receivedAt: new Date().toISOString(),
    detail: orderId ? `orderId=${orderId} statusLabel=${statusLabel ?? ""}` : undefined,
  };
  await intentStore.recordWebhook(ev);
  return NextResponse.json({ received: true, duplicate: false, applied, delivery, eventType });
}
