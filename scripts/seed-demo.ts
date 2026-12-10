/**
 * T15 seed: LIVE end-to-end demo on Stellar testnet.
 * - Generates/persists demo funder+escrow secrets to .env.local ONLY (never prints secrets).
 * - Flow A: guarded intent -> rate pin -> escrow lock -> release (demoReleasePath).
 * - Flow B: guarded intent (5s TTL) -> escrow lock -> expiry -> refund.
 * - Writes proof bundles to proof/<intentId>.json for the verification page + verify script.
 * Gaian leg: real client; without sandbox keys intents disclose
 * FIAT_LEG_NOT_EXECUTED. Nothing here fakes a fiat payout.
 * Run: pnpm tsx scripts/seed-demo.ts
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { EscrowService, HorizonPaymentSender } from "../src/escrow/service";
import { IntentService } from "../src/intents/service";
import { intentStore } from "../src/intents/store";
import { expireIntents } from "../src/intents/expiry";
import { buildBundle } from "../src/proof/bundles";
import { VIETQR_SANDBOX } from "../src/gaian/client";
import { GaianGateway } from "../src/gaian/gateway";

function loadEnvLocal() {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

function persistSecrets(secrets: Record<string, string>) {
  const p = path.join(process.cwd(), ".env.local");
  let existing = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
  for (const [k, v] of Object.entries(secrets)) {
    const re = new RegExp(`^${k}=.*$`, "m");
    existing = re.test(existing) ? existing.replace(re, `${k}=${v}`) : `${existing}\n${k}=${v}\n`;
  }
  fs.writeFileSync(p, existing, { mode: 0o600 });
}

async function main() {
  loadEnvLocal();
  const payments = new HorizonPaymentSender();

  if (!process.env.DEMO_FUNDER_SECRET) {
    const kp = Keypair.random();
    process.env.DEMO_FUNDER_SECRET = kp.secret();
    await payments.fundViaFriendbot(kp.publicKey());
    console.log(JSON.stringify({ step: "generated-demo-funder", publicKey: kp.publicKey() }));
  }
  if (!process.env.DEMO_ESCROW_SECRET) {
    const kp = Keypair.random();
    process.env.DEMO_ESCROW_SECRET = kp.secret();
    await payments.fundViaFriendbot(kp.publicKey());
    console.log(JSON.stringify({ step: "generated-demo-escrow-account", publicKey: kp.publicKey() }));
  }
  persistSecrets({ DEMO_FUNDER_SECRET: process.env.DEMO_FUNDER_SECRET, DEMO_ESCROW_SECRET: process.env.DEMO_ESCROW_SECRET });
  console.log(JSON.stringify({ step: "secrets-persisted-to-env-local", note: ".env.local is gitignored; secrets never printed" }));

  const escrow = new EscrowService({
    payments,
    funderSecret: process.env.DEMO_FUNDER_SECRET,
    escrowSecret: process.env.DEMO_ESCROW_SECRET,
  });
  const service = new IntentService(undefined, escrow, intentStore);
  const merchant = Keypair.random();
  await payments.fundViaFriendbot(merchant.publicKey()); // payee must exist on Stellar or release fails op_no_destination
  console.log(JSON.stringify({ step: "merchant-payee", publicKey: merchant.publicKey(), escrowMode: escrow.mode(), escrowAccount: escrow.escrowAccount(), gaianConfigured: new GaianGateway().isConfigured() }));

  const stamp = Date.now();
  // Flow A: settle-release demo path
  const a = await service.createGuardedIntent({
    qrString: VIETQR_SANDBOX, amountFiat: 250000, idempotencyKey: `seed-settle-${stamp}`,
    ttlSeconds: 3600, demoReleasePath: true, payee: merchant.publicKey(),
  });
  const bundleA = buildBundle(a, { fixtures: [...new Set([...(a.fixtures ?? []), "escrow-release-path-demo", ...(a.intent.holdReason ? ["fiat-leg-not-executed-gaian-not-configured"] : [])])] });
  fs.writeFileSync(path.join(process.cwd(), "proof", `${a.intent.id}.json`), JSON.stringify(bundleA, null, 2));
  console.log(JSON.stringify({ flow: "A-release", intentId: a.intent.id, state: a.intent.state, lockTx: a.escrow?.lockTxHash, releaseTx: a.escrow?.releaseTxHash, holdReason: a.intent.holdReason, verify: `/verify/${a.intent.id}` }));

  // Flow B: expiry refund
  const b = await service.createGuardedIntent({
    qrString: VIETQR_SANDBOX, amountFiat: 250000, idempotencyKey: `seed-refund-${stamp}`, ttlSeconds: 5,
  });
  console.log(JSON.stringify({ flow: "B-created", intentId: b.intent.id, state: b.intent.state, lockTx: b.escrow?.lockTxHash, expiresAt: b.intent.intentExpiresAt }));
  const funderPub = Keypair.fromSecret(process.env.DEMO_FUNDER_SECRET!).publicKey();
  const result = await expireIntents({ store: intentStore, escrow, now: new Date(Date.now() + 60_000), payerRefundTo: funderPub });
  const bAfter = intentStore.get(b.intent.id)!;
  const bundleB = buildBundle(bAfter, { fixtures: [...new Set([...(bAfter.fixtures ?? []), "expiry-refund-forced-clock+60s"])] });
  fs.writeFileSync(path.join(process.cwd(), "proof", `${b.intent.id}.json`), JSON.stringify(bundleB, null, 2));
  console.log(JSON.stringify({ flow: "B-refund", intentId: b.intent.id, state: bAfter.intent.state, refundTx: bAfter.escrow?.refundTxHash, expireResult: result, verify: `/verify/${b.intent.id}` }));
  console.log(JSON.stringify({ seedResult: "DONE", bundles: [`proof/${a.intent.id}.json`, `proof/${b.intent.id}.json`] }));
}

main().catch((e) => { console.error(JSON.stringify({ seedResult: "ERROR", error: String(e) })); process.exit(1); });
