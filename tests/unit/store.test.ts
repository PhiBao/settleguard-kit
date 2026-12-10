import { describe, expect, it } from "vitest";
import { IntentStore, normalizeStored, type StoredIntent } from "@/intents/store";
import type { SettlementIntent } from "@/intents/contracts";
import type { Pool } from "pg";

/** Minimal in-memory Pool double recording persisted payloads. */
class FakePool {
  intents = new Map<string, StoredIntent>();
  webhooks = new Map<string, string>();
  async query(sql: string, params: unknown[] = []) {
    if (sql.startsWith("select payload from intents")) {
      return { rows: [...this.intents.values()].map((s) => ({ payload: s })), rowCount: this.intents.size };
    }
    if (sql.startsWith("select idempotency_key from webhooks")) {
      return { rows: [...this.webhooks.keys()].map((k) => ({ idempotency_key: k })), rowCount: this.webhooks.size };
    }
    if (sql.startsWith("insert into intents")) {
      const payload = JSON.parse(String(params[4])) as StoredIntent;
      this.intents.set(String(params[0]), payload);
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith("insert into webhooks")) {
      const key = String(params[2]);
      if (this.webhooks.has(key)) return { rows: [], rowCount: 0 };
      this.webhooks.set(key, String(params[0]));
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith("update webhooks")) return { rows: [], rowCount: 1 };
    return { rows: [], rowCount: 1 }; // quotes/escrows/rates inserts
  }
}

function intent(id = "i1"): SettlementIntent {
  return {
    id, kind: "qr", amountFiat: 250000, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
    state: "QUOTED", providerMode: "gaian-sandbox", idempotencyKey: `idem-${id}`,
    intentExpiresAt: "2026-12-10T11:00:00Z", createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
  };
}

describe("durable intent store (fake pool)", () => {
  it("persists full StoredIntent and rehydrates on a fresh instance (cold start)", async () => {
    const pool = new FakePool() as unknown as Pool;
    const a = new IntentStore({ pool });
    await a.create(intent());
    await a.setQuote("i1", {
      quoteId: "qt_1", orderId: "ord_1", fiatAmount: 250000, fiatCurrency: "VND",
      settlementAmount: "9.88", settlementCurrency: "USDC", expiresAt: "2026-12-10T09:02:00Z", httpStatus: 200,
    });
    await a.setEscrow("i1", { mode: "native-hold", amount: "4.16", assetCode: "XLM", lockTxHash: "locktx" });

    const b = new IntentStore({ pool }); // simulates new serverless instance
    await b.hydrate();
    const got = b.get("i1");
    expect(got?.quote?.quoteId).toBe("qt_1");
    expect(got?.escrow?.lockTxHash).toBe("locktx");
    expect(b.findByOrderId("ord_1")?.intent.id).toBe("i1");
    // idempotent replay across instances: same key returns original, no duplicate
    const replay = await b.create({ ...intent("i2"), idempotencyKey: "idem-i1" });
    expect(replay.created).toBe(false);
    expect(replay.stored.intent.id).toBe("i1");
  });

  it("webhook claim is exactly-once across instances via DB unique key", async () => {
    const pool = new FakePool() as unknown as Pool;
    const a = new IntentStore({ pool });
    const b = new IntentStore({ pool });
    expect(await a.claimWebhookAsync("del-1")).toBe(true);
    expect(await b.claimWebhookAsync("del-1")).toBe(false);
    expect(await b.claimWebhookAsync("del-2")).toBe(true);
  });

  it("normalizeStored accepts legacy bare-intent payloads", () => {
    const legacy = { id: "old1", state: "SETTLED" };
    expect(normalizeStored(legacy)?.intent.id).toBe("old1");
    expect(normalizeStored(null)).toBeNull();
  });
});
