import * as fs from "node:fs";
import * as path from "node:path";
import Link from "next/link";
import { intentStore } from "@/intents/store";
import { buildBundle, verifyBundleShape } from "@/proof/bundles";
import { GaianClient } from "@/gaian/client";
import { Contract, TransactionBuilder, Account, rpc, scValToNative, nativeToScVal } from "@stellar/stellar-sdk";
import type { ProofBundle } from "@/intents/contracts";

export const dynamic = "force-dynamic";

function loadFromDisk(intentId: string): ProofBundle | null {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "proof", `${intentId}.json`), "utf8");
    return JSON.parse(raw) as ProofBundle;
  } catch {
    return null;
  }
}

/** Live re-check at render: Gaian order status + Horizon tx existence (fail-open label, never blocks page). */
async function liveChecks(bundle: ProofBundle): Promise<{ leg: string; result: string }[]> {
  const out: { leg: string; result: string }[] = [];
  const client = new GaianClient();
  if (bundle.quote?.orderId && client.isConfigured()) {
    try {
      const res = await client.getOrderStatus(bundle.quote.orderId);
      const st = (res.data as Record<string, unknown> | undefined)?.status;
      const label = (res.data as Record<string, unknown> | undefined)?.statusLabel;
      out.push({ leg: "gaian-order-live", result: `status ${st} (${label ?? "-"}) fetched just now` });
    } catch (e) {
      out.push({ leg: "gaian-order-live", result: `unavailable: ${e instanceof Error ? e.message.slice(0, 80) : "error"}` });
    }
  } else if (bundle.quote?.orderId) {
    out.push({ leg: "gaian-order-live", result: "Gaian keys not configured on this deployment; showing bundle-recorded status" });
  }
  const txs: [string, string | undefined][] = [
    ["escrow-lock", bundle.escrow?.lockTxHash],
    ["escrow-release", bundle.escrow?.releaseTxHash],
    ["escrow-refund", bundle.escrow?.refundTxHash],
    ["gaian-payout", bundle.quote?.transactionHash],
  ];
  for (const [leg, hash] of txs) {
    if (!hash) continue;
    try {
      const res = await fetch(`https://horizon-testnet.stellar.org/transactions/${encodeURIComponent(hash)}`, { signal: AbortSignal.timeout(6000) });
      out.push({ leg: `${leg}-horizon`, result: res.ok ? "found on Horizon testnet just now" : `HTTP ${res.status} (not found)` });
    } catch (e) {
      out.push({ leg: `${leg}-horizon`, result: `lookup failed: ${e instanceof Error ? e.message.slice(0, 60) : "error"}` });
    }
  }
  if (bundle.escrow?.guardContractId) {
    try {
      const server = new rpc.Server("https://soroban-testnet.stellar.org");
      const contract = new Contract(bundle.escrow.guardContractId);
      const tx = new TransactionBuilder(new Account(bundle.intent.fromAddress ?? "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN", "0"), { fee: "100", networkPassphrase: "Test SDF Network ; September 2015" })
        .addOperation(contract.call("get", nativeToScVal(bundle.intentId)))
        .setTimeout(0)
        .build();
      const sim = await server.simulateTransaction(tx);
      const retval = (sim as rpc.Api.SimulateTransactionSuccessResponse).result?.retval;
      const decoded = retval ? scValToNative(retval) : null;
      out.push({ leg: "soroban-guard-live", result: `guard state=${JSON.stringify(decoded, (_k, v) => (typeof v === "bigint" ? v.toString() : v))}` });
    } catch (e) {
      out.push({ leg: "soroban-guard-live", result: `lookup failed: ${e instanceof Error ? e.message.slice(0, 80) : "error"}` });
    }
  }
  return out;
}

export default async function VerifyPage({ params }: { params: Promise<{ intentId: string }> }) {
  const { intentId } = await params;
  await intentStore.hydrate();
  const stored = intentStore.get(intentId);
  const bundle: ProofBundle | null = stored ? buildBundle(stored) : loadFromDisk(intentId);

  if (!bundle) {
    return (
      <main style={{ padding: 24, maxWidth: 900, margin: "0 auto" }}>
        <p className="mono"><Link href="/">← SettleGuard ledger</Link></p>
        <h1>Verification not found</h1>
        <p>No intent or proof bundle for <code className="mono">{intentId}</code>. Create a guarded intent first — its bundle appears here with every leg.</p>
      </main>
    );
  }

  const checks = verifyBundleShape(bundle);
  const live = await liveChecks(bundle);
  const txLink = (hash?: string) => (hash ? `https://stellar.expert/explorer/testnet/tx/${hash}` : undefined);

  return (
    <main style={{ padding: 24, maxWidth: 900, margin: "0 auto" }}>
      <p className="mono"><Link href="/">← SettleGuard ledger</Link> · <span>verification</span></p>
      <h1 style={{ fontSize: 22, marginBottom: 4 }}>Proof bundle — {bundle.intentId}</h1>
      <p style={{ marginTop: 0 }}>
        <strong>{bundle.intent.state}</strong> · {bundle.intent.amountFiat} {bundle.intent.fiatCurrency} → {bundle.quote?.settlementAmount ?? "?"} {bundle.intent.settlementCurrency}
        {bundle.intent.holdReason ? <> · <span>held: {bundle.intent.holdReason}</span></> : null}
      </p>
      <p className="mono" style={{ fontSize: 12 }}>bundleHash {bundle.bundleHash.slice(0, 16)}… · created {bundle.createdAt}</p>

      {bundle.fixtures.length > 0 && (
        <p style={{ border: "1px solid var(--rule)", padding: "8px 12px", background: "var(--locked-bg)" }}>
          <strong>Disclosed demo fixtures:</strong> {bundle.fixtures.join(", ")}
        </p>
      )}

      <h2 style={{ fontSize: 16 }}>Live re-check (just now)</h2>
      {live.length === 0 ? (
        <p className="mono" style={{ fontSize: 12 }}>No live legs recorded for this bundle yet.</p>
      ) : (
        <ul className="mono" style={{ fontSize: 12 }}>
          {live.map((c) => <li key={c.leg}><strong>{c.leg}</strong>: {c.result}</li>)}
        </ul>
      )}

      <h2 style={{ fontSize: 16 }}>Legs</h2>
      <div className="table-scroll">
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 520 }}>
        <thead><tr><th style={{ textAlign: "left", borderBottom: "2px solid var(--rule-strong)", padding: 8 }}>Leg</th><th style={{ textAlign: "left", borderBottom: "2px solid var(--rule-strong)", padding: 8 }}>Status</th><th style={{ textAlign: "left", borderBottom: "2px solid var(--rule-strong)", padding: 8 }}>Detail</th></tr></thead>
        <tbody>
          {checks.map((c) => (
            <tr key={c.leg}>
              <td className="mono" style={{ borderBottom: "1px solid var(--rule)", padding: 8 }}>{c.leg}</td>
              <td style={{ borderBottom: "1px solid var(--rule)", padding: 8 }}><strong>{c.status}</strong></td>
              <td className="mono" style={{ borderBottom: "1px solid var(--rule)", padding: 8, fontSize: 12 }}>{c.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <h2 style={{ fontSize: 16 }}>On-chain proof (Stellar testnet)</h2>
      <ul className="mono" style={{ fontSize: 12 }}>
        {bundle.escrow?.lockTxHash && <li>lock: <a href={txLink(bundle.escrow.lockTxHash)} target="_blank" rel="noreferrer">{bundle.escrow.lockTxHash}</a></li>}
        {bundle.escrow?.releaseTxHash && <li>release: <a href={txLink(bundle.escrow.releaseTxHash)} target="_blank" rel="noreferrer">{bundle.escrow.releaseTxHash}</a></li>}
        {bundle.escrow?.refundTxHash && <li>refund: <a href={txLink(bundle.escrow.refundTxHash)} target="_blank" rel="noreferrer">{bundle.escrow.refundTxHash}</a></li>}
        {!bundle.escrow?.lockTxHash && <li>no escrow tx recorded yet</li>}
      </ul>

      <h2 style={{ fontSize: 16 }}>Gaian leg</h2>
      <p className="mono" style={{ fontSize: 12 }}>
        {bundle.quote
          ? `quoteId=${bundle.quote.quoteId} orderId=${bundle.quote.orderId ?? "-"} settlement=${bundle.quote.settlementAmount} ${bundle.quote.settlementCurrency} status=${bundle.quote.orderStatusLabel ?? "-"}`
          : "No Gaian quote — intent held (see holdReason). Nothing is faked."}
      </p>

      <h2 style={{ fontSize: 16 }}>Rate pin (Reflector)</h2>
      <p className="mono" style={{ fontSize: 12 }}>
        {bundle.ratePin
          ? `${bundle.ratePin.network} ${bundle.ratePin.assetLabel} = ${bundle.ratePin.price} (raw ${bundle.ratePin.priceRaw} / 10^${bundle.ratePin.decimals}) verdict=${bundle.ratePin.verdict} feedTs=${bundle.ratePin.feedTimestamp} contract=${bundle.ratePin.contractId}`
          : "No Reflector pin recorded."}
        {bundle.ratePinPost ? <><br />post-quote pin: {bundle.ratePinPost.network} {bundle.ratePinPost.assetLabel} = {bundle.ratePinPost.price} verdict={bundle.ratePinPost.verdict} feedTs={bundle.ratePinPost.feedTimestamp} (divergence gate checked before payout)</> : null}
      </p>
      <p style={{ fontSize: 12 }}>Re-verify locally: <code className="mono">pnpm verify:proof</code></p>
    </main>
  );
}
