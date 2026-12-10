import { describe, expect, it } from "vitest";
import { transitionIntent, canTransition, IllegalTransitionError } from "@/intents/machine";
import { guardDecision, fetchRatePin } from "@/reflector/guard";
import type { SettlementIntent } from "@/intents/contracts";

function intent(state: SettlementIntent["state"]): SettlementIntent {
  return {
    id: "i1", kind: "qr", amountFiat: 250000, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
    state, providerMode: "gaian-sandbox", idempotencyKey: "k1",
    intentExpiresAt: "2026-12-10T11:00:00Z", createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
  };
}

describe("intent machine", () => {
  it("happy path QUOTED→LOCKED→VERIFYING→SETTLING→SETTLED with fresh rate", () => {
    let i = intent("QUOTED");
    i = transitionIntent(i, "LOCKED", { escrowLocked: true });
    i = transitionIntent(i, "VERIFYING", {});
    i = transitionIntent(i, "SETTLING", { rateVerdict: "FRESH" });
    i = transitionIntent(i, "SETTLED", { rateVerdict: "FRESH" });
    expect(i.state).toBe("SETTLED");
  });

  it("stale rate blocks SETTLING/SETTLED (fails closed)", () => {
    const i = intent("VERIFYING");
    expect(() => transitionIntent(i, "SETTLING", { rateVerdict: "STALE" })).toThrow(IllegalTransitionError);
    expect(() => transitionIntent(i, "SETTLING", {})).toThrow(/rate not FRESH/);
    // stale can still HELD/REFUND
    expect(transitionIntent(i, "HELD", { rateVerdict: "STALE", holdReason: "STALE_RATE" }).state).toBe("HELD");
  });

  it("illegal jumps and terminal exits rejected", () => {
    expect(canTransition("QUOTED", "SETTLED")).toBe(false);
    expect(() => transitionIntent(intent("QUOTED"), "SETTLED", { rateVerdict: "FRESH" })).toThrow();
    expect(() => transitionIntent(intent("SETTLED"), "REFUNDED", {})).toThrow();
    expect(() => transitionIntent(intent("REFUNDED"), "LOCKED", {})).toThrow();
    expect(() => transitionIntent(intent("QUOTED"), "LOCKED", { escrowLocked: false })).toThrow(/lock tx required/);
  });

  it("guardDecision pure logic", () => {
    expect(guardDecision(null).allowedToSettle).toBe(false);
    expect(guardDecision({ verdict: "FRESH" }).allowedToSettle).toBe(true);
    expect(guardDecision({ verdict: "STALE" }).allowedToSettle).toBe(false);
    expect(guardDecision({ verdict: "FUTURE" }).allowedToSettle).toBe(false);
  });
});

describe.skipIf(!process.env.RUN_LIVE_REFLECTOR)("live rate guard (RUN_LIVE_REFLECTOR=1)", () => {
  it("fetches a fresh pin from Pulse mainnet-read", async () => {
    const r = await fetchRatePin();
    expect(r.pin).not.toBeNull();
    expect(r.verdict).toBe("FRESH");
    expect(r.pin!.network).toBe("mainnet-read");
  });
});
