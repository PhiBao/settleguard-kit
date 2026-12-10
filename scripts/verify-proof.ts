/**
 * Re-verify proof bundles in proof/*.json:
 * - recompute bundle hash (tamper = fail)
 * - check escrow tx hashes exist on Stellar testnet Horizon
 * Gaian ids are reported PRESENT_UNVERIFIED (sandbox check needs the tenant key).
 * Run: pnpm verify:proof   (exit 1 on tamper or claimed-but-missing tx)
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { Contract, TransactionBuilder, Account, rpc, scValToNative, nativeToScVal } from "@stellar/stellar-sdk";
import { GaianClient } from "../src/gaian/client";
import { verifyBundleShape } from "../src/proof/bundles";
import type { ProofBundle } from "../src/intents/contracts";

async function guardState(contractId: string, intentId: string, payer: string): Promise<string> {
  const server = new rpc.Server("https://soroban-testnet.stellar.org");
  const contract = new Contract(contractId);
  const source = new Account(payer, "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: "Test SDF Network ; September 2015" })
    .addOperation(contract.call("get", nativeToScVal(intentId)))
    .setTimeout(0)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`simulation error: ${sim.error}`);
  const retval = (sim as rpc.Api.SimulateTransactionSuccessResponse).result?.retval;
  const decoded = retval ? scValToNative(retval) : null;
  return String((decoded as { state?: unknown } | null)?.state ?? decoded ?? "null");
}

async function txExists(hash: string): Promise<boolean> {
  const res = await fetch(`https://horizon-testnet.stellar.org/transactions/${encodeURIComponent(hash)}`);
  return res.ok;
}

async function main() {
  const dir = path.join(process.cwd(), "proof");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
  if (files.length === 0) {
    console.log(JSON.stringify({ bundles: 0, result: "NO_BUNDLES_YET", note: "T15 creates live bundles under proof/. Hash logic covered by tests/unit/proof.test.ts" }));
    return;
  }
  let failed = false;
  for (const f of files) {
    const bundle = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as ProofBundle;
    const checks = await Promise.all(verifyBundleShape(bundle).map(async (c) => {
      if (c.leg === "quote" && bundle.quote?.orderId) {        const client = new GaianClient();
        if (client.isConfigured()) {
          try {
            const res = await client.getOrderStatus(bundle.quote.orderId);
            const status = Number((res.data as Record<string, unknown> | undefined)?.status);
            return { ...c, status: status === 10 ? ("VERIFIED" as const) : ("PRESENT_UNVERIFIED" as const), detail: `${c.detail} gaian status=${status}` };
          } catch (e) {
            return { ...c, detail: `${c.detail} recheck-failed=${e instanceof Error ? e.message.slice(0, 80) : "error"}` };
          }
        }
      }
      if (c.leg === "escrow-lock" && bundle.escrow?.lockTxHash) {
        const found = await txExists(bundle.escrow.lockTxHash).catch(() => false);
        return { ...c, status: found ? ("VERIFIED" as const) : ("MISSING" as const), detail: `${c.detail} horizon=${found ? "found" : "NOT FOUND"}` };
      }
      if (c.leg === "escrow-terminal") {
        const h = bundle.escrow?.refundTxHash ?? bundle.escrow?.releaseTxHash;
        if (h) {
          const found = await txExists(h).catch(() => false);
          return { ...c, status: found ? ("VERIFIED" as const) : ("MISSING" as const), detail: `${c.detail} horizon=${found ? "found" : "NOT FOUND"}` };
        }
      }
      return c;
    }));
    if (bundle.escrow?.guardContractId) {
      const expected = bundle.intent.state === "SETTLED" ? "Settled" : bundle.intent.state === "REFUNDED" ? "Refunded" : "Locked";
      try {
        const state = await guardState(bundle.escrow.guardContractId, bundle.intentId, bundle.intent.fromAddress ?? "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");
        checks.push({ leg: "soroban-guard", status: state === expected ? "VERIFIED" : "MISSING", detail: `guard contract ${bundle.escrow.guardContractId.slice(0, 8)}… state=${state} expected=${expected}` });
        if (state !== expected) failed = true;
      } catch (e) {
        checks.push({ leg: "soroban-guard", status: "MISSING", detail: `guard get failed: ${e instanceof Error ? e.message.slice(0, 120) : "error"}` });
        failed = true;
      }
    }
    const tampered = checks.some((c) => c.status === "TAMPERED");
    const missingClaimed = checks.some((c) => c.leg.startsWith("escrow") && c.status === "MISSING" && (bundle.escrow?.lockTxHash || bundle.escrow?.refundTxHash || bundle.escrow?.releaseTxHash));
    if (tampered || missingClaimed) failed = true;
    console.log(JSON.stringify({ file: f, intentId: bundle.intentId, fixtures: bundle.fixtures, checks }));
  }
  console.log(JSON.stringify({ bundles: files.length, result: failed ? "FAIL" : "PASS" }));
  if (failed) process.exit(1);
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e) })); process.exit(1); });
