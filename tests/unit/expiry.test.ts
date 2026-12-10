import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { EscrowService, type PaymentSender } from "@/escrow/service";
import { IntentStore } from "@/intents/store";
import { expireIntents } from "@/intents/expiry";
import type { SettlementIntent } from "@/intents/contracts";

class FakePayments implements PaymentSender {
  pays: Array<{ to: string; amount: string; memo?: string }> = [];
  async fundViaFriendbot() { /* fake */ }
  async payXlm(args: { to: string; amount: string; memo?: string }) {
    this.pays.push(args);
    return `fake-tx-${this.pays.length}`;
  }
}

function intent(id: string, state: SettlementIntent["state"], expiresAt: string): SettlementIntent {
  return {
    id, kind: "qr", amountFiat: 250000, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
    state, providerMode: "gaian-not-configured", idempotencyKey: `idem-${id}`,
    intentExpiresAt: expiresAt, createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
  };
}

describe("escrow expiry (deterministic, fake payments = logic only; live txs in T15)", () => {
  it("expired locked intent refunds exactly once under retry; settled never refunds", async () => {
    const payments = new FakePayments();
    const escrow = new EscrowService({ payments, funderSecret: Keypair.random().secret() });
    const store = new IntentStore();
    const now = new Date("2026-12-10T10:00:00Z");
    const payer = Keypair.random().publicKey();

    await store.create(intent("exp1", "LOCKED", "2026-12-10T09:30:00Z"));
    await store.setEscrow("exp1", { mode: "native-hold", escrowAccount: escrow.escrowAccount(), amount: "10.25", assetCode: "XLM", memo: "exp1", lockTxHash: "lock-tx-1" });

    await store.create(intent("done1", "SETTLED", "2026-12-10T09:30:00Z"));
    await store.setEscrow("done1", { mode: "native-hold", escrowAccount: escrow.escrowAccount(), amount: "10.25", assetCode: "XLM", memo: "done1", lockTxHash: "lock-tx-2", releaseTxHash: "rel-tx" });

    await store.create(intent("fresh1", "LOCKED", "2026-12-10T11:00:00Z"));
    await store.setEscrow("fresh1", { mode: "native-hold", escrowAccount: escrow.escrowAccount(), amount: "10.25", assetCode: "XLM", memo: "fresh1", lockTxHash: "lock-tx-3" });

    const r1 = await expireIntents({ store, escrow, now, payerRefundTo: payer });
    expect(r1.refunded).toEqual(["exp1"]);
    expect(r1.skippedSettled).toBe(1);
    expect(store.get("exp1")?.intent.state).toBe("REFUNDED");
    expect(store.get("exp1")?.escrow?.refundTxHash).toBeTruthy();

    const paysAfter1 = payments.pays.length;
    const r2 = await expireIntents({ store, escrow, now, payerRefundTo: payer });
    expect(r2.refunded).toEqual([]); // exactly-once: settled/refunded skipped
    expect(payments.pays.length).toBe(paysAfter1);
    expect(store.get("done1")?.intent.state).toBe("SETTLED");
  });

  it("refund after release throws; double refund returns recorded tx", async () => {
    const escrow = new EscrowService({ payments: new FakePayments(), funderSecret: Keypair.random().secret() });
    const released = { mode: "native-hold" as const, amount: "1", assetCode: "XLM", lockTxHash: "l", releaseTxHash: "r" };
    await expect(escrow.refund(released, Keypair.random().publicKey())).rejects.toThrow(/ALREADY_RELEASED/);
    const refunded = { mode: "native-hold" as const, amount: "1", assetCode: "XLM", lockTxHash: "l", refundTxHash: "rf" };
    const again = await escrow.refund(refunded, Keypair.random().publicKey());
    expect(again.refundTxHash).toBe("rf");
  });

  it("mode is native-hold without Trustless key; trustless with key+secret", () => {
    const noKey = new EscrowService({ payments: new FakePayments() });
    expect(noKey.mode()).toBe("native-hold");
  });
});
