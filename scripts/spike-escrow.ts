/**
 * T04 spike (updated for Trustless v1/dev): real escrow lock+release via
 * EscrowService against dev.api.trustlesswork.com (testnet).
 * Requires TRUSTLESS_API_KEY + DEMO_FUNDER_SECRET in .env.local.
 * Prints statuses/hashes only. Run: pnpm spike:escrow
 */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { EscrowService, HorizonPaymentSender } from "../src/escrow/service";
import { Keypair } from "@stellar/stellar-sdk";

async function main() {
  const escrow = new EscrowService({ payments: new HorizonPaymentSender() });
  console.log(JSON.stringify({ spike: "escrow", mode: escrow.mode(), at: new Date().toISOString() }));
  if (escrow.mode() !== "trustless") {
    console.log(JSON.stringify({ result: "BLOCKED_NO_KEYS", note: "Set TRUSTLESS_API_KEY + DEMO_FUNDER_SECRET in .env.local" }));
    return;
  }
  await escrow.ensureDemoFunder();
  const intent = {
    id: `intent_spike_${Date.now()}`, kind: "qr" as const, amountFiat: 250000, fiatCurrency: "VND",
    settlementCurrency: "USDC", chainId: 148, state: "QUOTED" as const, providerMode: "gaian-sandbox" as const,
    idempotencyKey: `spike-${Date.now()}`, intentExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  const lock = await escrow.lock(intent, "10");
  console.log(JSON.stringify({ step: "lock", mode: lock.mode, contractId: lock.contractId, lockTxHash: lock.lockTxHash?.slice(0, 16) }));
  const released = await escrow.release(lock, escrow.funderPublicKey());
  console.log(JSON.stringify({ step: "release", releaseTxHash: released.releaseTxHash?.slice(0, 16) }));
  void Keypair;
  console.log(JSON.stringify({ result: "TRUSTLESS_LIVE_OK", contractId: lock.contractId }));
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e).slice(0, 500) })); process.exit(1); });
