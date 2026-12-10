/** T04b live trial: Trustless Work v1 (dev/testnet) deploy→fund→approve→release.
 * Uses the demo funder + a local merchant key file. Prints statuses/hashes only.
 * Run: pnpm tsx scripts/spike-trustless-v1.ts */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import * as fs from "node:fs";
import { Keypair, Networks } from "@stellar/stellar-sdk";
import { signXdrExactly } from "../src/escrow/client";

const BASE = "https://dev.api.trustlesswork.com";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

async function api(path: string, body: unknown) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "x-api-key": process.env.TRUSTLESS_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* keep */ }
  return { status: res.status, json, text };
}

function unsignedOf(json: Record<string, unknown>): string {
  const d = (json.data ?? json) as Record<string, unknown>;
  return String(d.unsignedTransaction ?? d.unsignedXdr ?? "");
}
function contractIdOf(json: Record<string, unknown>): string {
  const d = (json.data ?? json) as Record<string, unknown>;
  for (const k of ["contractId", "contract_id", "escrowContractId", "address"]) {
    if (typeof d[k] === "string" && (d[k] as string).startsWith("C")) return d[k] as string;
  }
  return "";
}

async function buildSignSend(path: string, body: unknown, secret: string, label: string) {
  const r = await api(path, body);
  console.log(JSON.stringify({ step: label, httpStatus: r.status, keys: Object.keys((r.json.data ?? r.json) as object) }));
  if (r.status >= 300) throw new Error(`${label} failed ${r.status}: ${r.text.slice(0, 300)}`);
  const xdr = unsignedOf(r.json);
  if (!xdr) throw new Error(`${label}: no unsigned tx in response`);
  const signed = signXdrExactly(xdr, secret, Networks.TESTNET);
  const sent = await api("/helper/send-transaction", { signedXdr: signed });
  const sd = (sent.json.data ?? sent.json) as Record<string, unknown>;
  console.log(JSON.stringify({ step: `${label}-sent`, httpStatus: sent.status, hash: String(sd.hash ?? sd.transactionHash ?? "").slice(0, 16), keys: Object.keys(sd) }));
  if (sent.status >= 300) throw new Error(`${label} send failed ${sent.status}: ${sent.text.slice(0, 300)}`);
  return { build: r.json, sent: sent.json };
}

async function main() {
  const funderKp = Keypair.fromSecret(process.env.DEMO_FUNDER_SECRET!);
  const funder = funderKp.publicKey();
  const merchant = JSON.parse(fs.readFileSync("/tmp/opencode/tw-merchant.json", "utf8")) as { pub: string; secret: string };
  const engagementId = `SG-V1TRIAL-${Date.now()}`;

  const deploy = await buildSignSend("/deployer/single-release", {
    signer: funder, engagementId, title: "SettleGuard v1 trial",
    description: "Trustless v1 dev live trial (deploy/fund/approve/release)",
    roles: { approver: funder, serviceProvider: merchant.pub, platformAddress: funder, releaseSigner: funder, disputeResolver: funder, receiver: merchant.pub },
    amount: 10, platformFee: 0,
    milestones: [{ description: "Settlement", status: "pending", approved: false }],
    trustline: { address: USDC_ISSUER, symbol: "USDC" },
  }, funderKp.secret(), "deploy");

  let contractId = contractIdOf(deploy.build) || contractIdOf(deploy.sent);
  console.log(JSON.stringify({ step: "contractId", contractId: contractId || "(none in response)" }));
  if (!contractId) {
    // Look it up via helper by engagementId
    const res = await fetch(`${BASE}/helper/get-escrows-by-role?engagementId=${encodeURIComponent(engagementId)}`, {
      headers: { "x-api-key": process.env.TRUSTLESS_API_KEY! },
    });
    const t = await res.text();
    console.log(JSON.stringify({ step: "lookup", httpStatus: res.status, body: t.slice(0, 400) }));
    const m = t.match(/C[A-Z2-7]{55}/);
    if (m) contractId = m[0];
  }
  if (!contractId) throw new Error("contractId not discoverable");
  console.log(JSON.stringify({ contractId }));

  await buildSignSend("/escrow/single-release/fund-escrow", { contractId, signer: funder, amount: 10 }, funderKp.secret(), "fund");
  await buildSignSend("/escrow/single-release/approve-milestone", { contractId, milestoneIndex: "0", approver: funder }, funderKp.secret(), "approve");
  const rel = await buildSignSend("/escrow/single-release/release-funds", { contractId, releaseSigner: funder }, funderKp.secret(), "release");
  console.log(JSON.stringify({ result: "TRUSTLESS_V1_LIVE_OK", contractId, engagementId, release: rel.sent }));
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e).slice(0, 600) })); process.exit(1); });
