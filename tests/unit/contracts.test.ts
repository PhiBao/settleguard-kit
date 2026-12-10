import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  SettlementIntentSchema, QuoteReceiptSchema, EscrowLockSchema, RatePinSchema,
  ProofBundleSchema, WebhookEventSchema, LEGAL_TRANSITIONS,
} from "@/intents/contracts";

const intent = {
  id: "intent_1", kind: "qr" as const,
  qrString: "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B",
  amountFiat: 250000, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
  state: "QUOTED" as const, providerMode: "gaian-sandbox" as const,
  idempotencyKey: "idem-1", intentExpiresAt: "2026-12-10T10:00:00.000Z",
  createdAt: "2026-12-10T09:00:00.000Z", updatedAt: "2026-12-10T09:00:00.000Z",
};

describe("core contracts", () => {
  it("valid fixtures parse for every contract", () => {
    expect(SettlementIntentSchema.parse(intent).id).toBe("intent_1");
    expect(QuoteReceiptSchema.parse({ quoteId: "qt_1", fiatAmount: 250000, fiatCurrency: "VND", settlementAmount: "10.25", settlementCurrency: "USDC", expiresAt: "2026-12-10T09:02:00Z", httpStatus: 200 }).quoteId).toBe("qt_1");
    expect(EscrowLockSchema.parse({ mode: "native-hold", amount: "10.25", assetCode: "USDC" }).mode).toBe("native-hold");
    expect(RatePinSchema.parse({ contractId: "CA5Z", network: "mainnet-read", rpcUrl: "https://rpc.lightsail.network/", assetLabel: "Other:USDC", priceRaw: "100014759069758", decimals: 14, price: 1.0001, feedTimestamp: 1796895600, fetchedAt: "2026-12-10T09:45:24Z", verdict: "FRESH", maxAgeSec: 3600 }).verdict).toBe("FRESH");
    expect(WebhookEventSchema.parse({ id: "wh_1", provider: "gaian", signatureValid: true, timestampSec: 1, idempotencyKey: "k", eventType: "order.completed", applied: true, receivedAt: "2026-12-10T09:00:00Z" }).applied).toBe(true);
    const bundle = ProofBundleSchema.parse({ intentId: "intent_1", bundleHash: "abc", createdAt: intent.createdAt, intent, fixtures: ["demo-ttl-shortened"] });
    expect(bundle.fixtures).toContain("demo-ttl-shortened");
  });

  it("invalid fixtures fail (bad state, negative amount, missing ids)", () => {
    expect(() => SettlementIntentSchema.parse({ ...intent, state: "BOGUS" })).toThrow();
    expect(() => SettlementIntentSchema.parse({ ...intent, amountFiat: -5 })).toThrow();
    expect(() => SettlementIntentSchema.parse({ ...intent, id: "" })).toThrow();
    expect(() => QuoteReceiptSchema.parse({ fiatAmount: 1 })).toThrow();
  });

  it("terminal states have no outgoing transitions; HELD can recover", () => {
    expect(LEGAL_TRANSITIONS.SETTLED).toEqual([]);
    expect(LEGAL_TRANSITIONS.REFUNDED).toEqual([]);
    expect(LEGAL_TRANSITIONS.HELD).toContain("REFUNDED");
  });

  it("core contracts import no gateway module", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/intents/contracts.ts"), "utf8");
    for (const bad of ["@/gaian", "@/escrow", "@/custody", "@/reflector", "GAIAN_API_KEY", "x-api-key"]) {
      expect(src).not.toContain(bad);
    }
  });
});
