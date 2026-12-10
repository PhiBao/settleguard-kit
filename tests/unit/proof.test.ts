import { describe, expect, it } from "vitest";
import { buildBundle, canonicalJson, computeBundleHash, verifyBundleShape } from "@/proof/bundles";
import type { StoredIntent } from "@/intents/store";

const stored: StoredIntent = {
  intent: {
    id: "intent_1", kind: "qr", amountFiat: 250000, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
    state: "LOCKED", providerMode: "native-hold" as never, idempotencyKey: "k1",
    intentExpiresAt: "2026-12-10T11:00:00Z", createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
  },
  escrow: { mode: "native-hold", amount: "10.25", assetCode: "XLM", lockTxHash: "abc123tx" },
};

describe("proof bundles", () => {
  it("hash is stable regardless of key order; tamper detected", () => {
    const b = buildBundle(stored, { fixtures: ["demo-ttl-shortened"] });
    expect(b.bundleHash).toMatch(/^[0-9a-f]{64}$/);
    const checks = verifyBundleShape(b);
    expect(checks.find((c) => c.leg === "bundle-hash")?.status).toBe("VERIFIED");
    const tampered = { ...b, bundleHash: "deadbeef" };
    expect(verifyBundleShape(tampered).find((c) => c.leg === "bundle-hash")?.status).toBe("TAMPERED");
    expect(computeBundleHash({ ...b, bundleHash: undefined } as never)).toBe(b.bundleHash);
  });

  it("missing legs are MISSING, never green", () => {
    const b = buildBundle(stored);
    const checks = verifyBundleShape(b);
    expect(checks.find((c) => c.leg === "quote")?.status).toBe("MISSING");
    expect(checks.find((c) => c.leg === "rate-pin")?.status).toBe("MISSING");
    expect(b.staleLegs).toContain("quote");
    expect(b.staleLegs).toContain("rate-pin");
  });

  it("canonicalJson sorts keys recursively", () => {
    expect(canonicalJson({ b: { d: 1, c: 2 }, a: 1 })).toBe('{"a":1,"b":{"c":2,"d":1}}');
  });
});
