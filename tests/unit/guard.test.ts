import { describe, expect, it } from "vitest";
import { rateDivergence } from "@/reflector/guard";
import type { RatePin } from "@/intents/contracts";

function pin(price: number, verdict: RatePin["verdict"] = "FRESH"): RatePin {
  return {
    contractId: "CA5Z", network: "mainnet-read", rpcUrl: "https://rpc.lightsail.network/",
    assetLabel: "Other:USDC", priceRaw: String(Math.round(price * 1e14)), decimals: 14,
    price, feedTimestamp: 1796928300, fetchedAt: "2026-12-10T18:00:00Z", verdict, maxAgeSec: 3600,
  };
}

describe("rateDivergence (load-bearing Reflector gate)", () => {
  it("stable pins pass", () => {
    expect(rateDivergence(pin(1.0005), pin(1.0006)).blocked).toBe(false);
  });
  it("USDC depeg beyond 2% blocks (pre or post)", () => {
    expect(rateDivergence(pin(0.97), pin(0.97)).blocked).toBe(true);
    expect(rateDivergence(pin(1.0), pin(1.03)).blocked).toBe(true);
    expect(rateDivergence(pin(1.0), pin(1.03)).reason).toMatch(/depeg/);
  });
  it("movement beyond 1% between pins blocks", () => {
    const r = rateDivergence(pin(1.0), pin(1.015));
    expect(r.blocked).toBe(true);
    expect(r.reason).toMatch(/moved/);
  });
  it("non-FRESH pin blocks", () => {
    expect(rateDivergence(pin(1.0, "STALE"), pin(1.0)).blocked).toBe(true);
  });
  it("custom thresholds respected", () => {
    expect(rateDivergence(pin(1.0), pin(1.015), { moveThreshold: 0.02 }).blocked).toBe(false);
  });
});
