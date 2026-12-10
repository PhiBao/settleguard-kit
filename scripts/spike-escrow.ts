/**
 * T04 spike: Trustless Work v2 escrow build calls.
 * Without TRUSTLESS_API_KEY: probes the real beta endpoint with a dummy key
 * (expect 401) and records BLOCKED evidence. Never fabricates a contract/tx.
 * Run: pnpm spike:escrow
 */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { Keypair } from "@stellar/stellar-sdk";
import { TrustlessClient, TrustlessNotConfiguredError } from "../src/escrow/client";

async function main() {
  const client = new TrustlessClient();
  console.log(JSON.stringify({ spike: "escrow", baseUrl: client.baseUrl, configured: client.isConfigured(), at: new Date().toISOString() }));

  const demo = Keypair.random();
  const signer = demo.publicKey();
  const admin = Keypair.random().publicKey(); // admin must be distinct (docs rule)
  const body = {
    signer,
    engagementId: `SG-SPIKE-${Date.now()}`,
    title: "SettleGuard spike escrow",
    description: "T04 spike: lock/release/refund paths on Stellar testnet via Trustless Work v2.",
    roles: {
      approvers: [signer], serviceProviders: [signer], platform: signer,
      releaseSigners: [signer], disputeResolvers: [signer], receiver: signer,
      admin, observers: [],
    },
    amount: 1, platformFee: 0,
    milestones: [{ description: "Spike settlement", status: "pending", approvalsTarget: 1 }],
  };

  if (!client.isConfigured()) {
    const probe = new TrustlessClient({ apiKey: "spike-probe-dummy-key" });
    try {
      const res = await probe.deployEscrow(body);
      console.log(JSON.stringify({ probe: "deploy(dummy key)", httpStatus: res.status, json: res.json }));
    } catch (e) {
      console.log(JSON.stringify({ probe: "deploy(dummy key)", error: String(e) }));
    }
    console.log(JSON.stringify({ result: "BLOCKED_NO_KEYS", fallback: "EscrowService falls back to Stellar-native testnet escrow hold (real txs, labeled in README) until TRUSTLESS_API_KEY is set; Trustless build/sign/submit path activates unchanged. See docs/spikes/escrow.md" }));
    return;
  }

  try {
    const deploy = await client.deployEscrow(body);
    console.log(JSON.stringify({ step: "deploy", httpStatus: deploy.status, contractId: deploy.json.contractId, txHash: deploy.json.txHash }));
    console.log(JSON.stringify({ result: deploy.status === 200 ? "BUILD_OK_UNSIGNED_XDR" : "FAIL_DEPLOY", note: "Sign exactly as returned, submit via sendTransaction; fund/release follow same loop (see src/escrow/client.ts)." }));
  } catch (e) {
    if (e instanceof TrustlessNotConfiguredError) { console.log(JSON.stringify({ result: "BLOCKED_NO_KEYS" })); return; }
    throw e;
  }
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e) })); process.exit(1); });
