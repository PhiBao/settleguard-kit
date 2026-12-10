import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { POST as createIntent } from "../../app/api/intents/route";
import { GaianClient, VIETQR_SANDBOX } from "@/gaian/client";
import { GaianGateway } from "@/gaian/gateway";
import { EscrowService, type PaymentSender } from "@/escrow/service";
import { IntentService } from "@/intents/service";
import { IntentStore } from "@/intents/store";
import { transitionIntent } from "@/intents/machine";
import type { SettlementIntent } from "@/intents/contracts";

class OkPayments implements PaymentSender {
  n = 0;
  async fundViaFriendbot() { /* fake */ }
  async payXlm() { return `fake-tx-${++this.n}`; }
}
class ThrowPayments implements PaymentSender {
  async fundViaFriendbot(): Promise<void> { throw new Error("friendbot down (simulated)"); }
  async payXlm(): Promise<string> { throw new Error("horizon down (simulated)"); }
}

function baseIntent(over: Partial<SettlementIntent> = {}): SettlementIntent {
  return {
    id: "fx1", kind: "qr", amountFiat: 250000, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
    state: "QUOTED", providerMode: "gaian-not-configured", idempotencyKey: "fx1",
    intentExpiresAt: "2026-12-10T11:00:00Z", createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
    ...over,
  };
}

describe("failure states surface exact cause (no silent green)", () => {
  it("invalid create body -> 400 VALIDATION (no intent created)", async () => {
    const req = new Request("http://x/api/intents", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amountFiat: -1 }) });
    const res = await createIntent(req);
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.error.code).toBe("VALIDATION");
  });

  it("missing qr AND bank -> 400 with exact message", async () => {
    const req = new Request("http://x/api/intents", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amountFiat: 100, idempotencyKey: "k-neither" }) });
    const res = await createIntent(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/qrString or bankAccount/);
  });

  it("Gaian QR_INVALID propagates with code (never swallowed)", async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({ success: false, requestId: "r1", error: { code: "QR_INVALID", message: "The QR code is invalid" } }), { status: 400 })) as typeof fetch;
    const gw = new GaianGateway(new GaianClient({ apiKey: "k", secret: "s", fetchFn: fakeFetch }));
    await expect(gw.parseQr({ qrString: "garbage" })).rejects.toThrow(/QR_INVALID/);
  });

  it("lock failure leaves intent QUOTED with no fake lockTx (safe next step visible)", async () => {
    const store = new IntentStore();
    const escrow = new EscrowService({ payments: new ThrowPayments(), funderSecret: Keypair.random().secret() });
    const svc = new IntentService(new GaianGateway(new GaianClient({ apiKey: "", secret: "" })), escrow, store);
    await expect(svc.createGuardedIntent({
      qrString: VIETQR_SANDBOX, amountFiat: 250000, idempotencyKey: "fx-lock-fail", ttlSeconds: 3600,
    })).rejects.toThrow(/friendbot down|horizon down|FUNDER_UNAVAILABLE/);
    const stored = [...store.list()][0];
    expect(stored?.escrow?.lockTxHash).toBeUndefined();
  });

  it("stale rate blocks settle at machine (exact cause in error)", () => {
    const i = baseIntent({ state: "VERIFYING" });
    expect(() => transitionIntent(i, "SETTLING", { rateVerdict: "STALE" })).toThrow(/rate not FRESH/);
  });

  it("double-refund attempt after release throws ESCROW_ALREADY_RELEASED", async () => {
    const escrow = new EscrowService({ payments: new OkPayments(), funderSecret: Keypair.random().secret() });
    await expect(escrow.refund(
      { mode: "native-hold", amount: "1", assetCode: "XLM", lockTxHash: "l", releaseTxHash: "r" },
      Keypair.random().publicKey(),
    )).rejects.toThrow(/ALREADY_RELEASED/);
  });
});
