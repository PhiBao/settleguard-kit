/** Ops check: create an intent, then (next process) replay by idempotency key.
 * Run twice: `pnpm tsx scripts/check-store.ts` — second run must report created:false. */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { intentStore } from "../src/intents/store";

async function main() {
  await intentStore.hydrate();
  const now = new Date().toISOString();
  const { stored, created } = await intentStore.create({
    id: `intent_dbcheck_${Date.now()}`,
    kind: "qr", amountFiat: 1, fiatCurrency: "VND", settlementCurrency: "USDC", chainId: 148,
    state: "HELD", providerMode: "gaian-not-configured", idempotencyKey: "db-check-1",
    intentExpiresAt: now, createdAt: now, updatedAt: now, holdReason: "DB_CHECK",
  });
  console.log(JSON.stringify({ id: stored.intent.id, state: stored.intent.state, created }));
  const again = intentStore.get(stored.intent.id);
  console.log(JSON.stringify({ reread: Boolean(again), listCount: intentStore.list().length }));
}

main().catch((e) => { console.error(JSON.stringify({ error: String(e) })); process.exit(1); });
