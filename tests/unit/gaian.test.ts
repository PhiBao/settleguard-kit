import { describe, expect, it, beforeEach } from "vitest";
import crypto from "node:crypto";
import { GaianClient } from "@/gaian/client";
import { GaianGateway, verifyGaianWebhookSignature, webhookTimestampFresh } from "@/gaian/gateway";
import { IntentStore } from "@/intents/store";
import { POST } from "../../app/api/gaian/webhook/route";
import { intentStore } from "@/intents/store";

const SECRET = "whsec-test-secret";
function sign(ts: string, body: string) {
  return "sha256=" + crypto.createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex");
}
function whReq(delivery: string, body: string, ts: string, sig: string) {
  return new Request("http://x/api/gaian/webhook", {
    method: "POST",
    headers: { "x-gaian-timestamp": ts, "x-gaian-signature": sig, "x-gaian-delivery": delivery, "x-gaian-event": "order.status.updated", "content-type": "application/json" },
    body,
  });
}

beforeEach(() => { process.env.GAIAN_WEBHOOK_SECRET = SECRET; });

describe("gaian webhook signature", () => {
  it("valid signature passes; tampered body and stale timestamp fail", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const body = '{"orderId":"ord_1","status":10,"statusLabel":"completed"}';
    expect(verifyGaianWebhookSignature({ secret: SECRET, timestamp: ts, rawBody: body, signatureHeader: sign(ts, body) })).toBe(true);
    expect(verifyGaianWebhookSignature({ secret: SECRET, timestamp: ts, rawBody: body + " ", signatureHeader: sign(ts, body) })).toBe(false);
    expect(webhookTimestampFresh(Number(ts), Number(ts) + 301)).toBe(false);
    expect(webhookTimestampFresh(Number(ts), Number(ts) + 60)).toBe(true);
  });

  it("route: forged=401, duplicate delivery applies once (200 duplicate)", async () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const body = '{"orderId":"ord_1","status":10,"statusLabel":"completed"}';
    const bad = await POST(whReq("del-forge-1", body, ts, "sha256=deadbeef"));
    expect(bad.status).toBe(401);

    const ok1 = await POST(whReq("del-ok-1", body, ts, sign(ts, body)));
    expect(ok1.status).toBe(200);
    const j1 = (await ok1.json()) as { duplicate: boolean }; expect(j1.duplicate).toBe(false);

    const ok2 = await POST(whReq("del-ok-1", body, ts, sign(ts, body)));
    const j2 = (await ok2.json()) as { duplicate: boolean }; expect(j2.duplicate).toBe(true);
    expect(intentStore.getWebhook("del-ok-1")?.applied).toBeDefined();
  });

  it("route: stale timestamp rejected even with valid signature", async () => {
    const oldTs = String(Math.floor(Date.now() / 1000) - 3600);
    const body = '{"orderId":"ord_2"}';
    const res = await POST(whReq("del-old-1", body, oldTs, sign(oldTs, body)));
    expect(res.status).toBe(401);
  });
});

describe("gaian gateway mapping (injected fetch)", () => {
  it("createQuote maps receipt; verifyOrder branches on data.status not HTTP 200", async () => {
    const calls: string[] = [];
    const fakeFetch = (async (url: string) => {
      calls.push(url);
      const isQuote = url.includes("/quote");
      const payload = isQuote
        ? { success: true, requestId: "req_q", data: { quoteId: "qt_1", fiatAmount: 250000, fiatCurrency: "VND", settlementAmount: "10.25", settlementCurrency: "USDC", exchangeRate: "24390", protocolFeeUsd: "0.10", minimumFeeUsd: "0.50", expiresAt: "2026-12-10T09:02:00Z" } }
        : { success: true, requestId: "req_v", data: { orderId: "ord_1", status: 0, statusLabel: "pending", transactionHash: "abc", message: "not found yet" } };
      return new Response(JSON.stringify(payload), { status: 200 });
    }) as typeof fetch;
    const gw = new GaianGateway(new GaianClient({ apiKey: "k", secret: "s", fetchFn: fakeFetch }));
    const q = await gw.createQuote({ qrString: "x", amount: 250000, chainId: 148, settlementCurrency: "USDC" });
    expect(q.quoteId).toBe("qt_1"); expect(q.settlementAmount).toBe("10.25");
    const v = await gw.verifyOrder("ord_1", "abc");
    expect(v.kind).toBe("pending"); // HTTP 200 but status 0 → not verified
    expect(calls.length).toBe(2);
  });

  it("store idempotency: same key returns same intent, created=false", async () => {
    const s = new IntentStore();
    const intent = {
      id: "i1", kind: "qr" as const, amountFiat: 1, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
      state: "QUOTED" as const, providerMode: "gaian-sandbox" as const, idempotencyKey: "k1",
      intentExpiresAt: "2026-12-10T10:00:00Z", createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
    };
    const a = await s.create(intent);
    const b = await s.create({ ...intent, id: "i2" });
    expect(a.created).toBe(true); expect(b.created).toBe(false); expect(b.stored.intent.id).toBe("i1");
  });
});
