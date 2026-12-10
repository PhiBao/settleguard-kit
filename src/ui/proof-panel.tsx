import type { StoredIntent } from "@/intents/store";
import { buildBundle, verifyBundleShape } from "@/proof/bundles";

export function ProofPanel({ stored }: { stored: StoredIntent }) {
  const bundle = buildBundle(stored);
  const checks = verifyBundleShape(bundle);
  const txUrl = (h?: string) => (h ? `https://stellar.expert/explorer/testnet/tx/${h}` : undefined);
  return (
    <div style={{ border: "1px solid var(--rule)", background: "var(--paper-raised)", padding: 14, borderRadius: "var(--radius-doc)" }}>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Proof panel</h3>
      <div className="mono" style={{ fontSize: 11, wordBreak: "break-all" }}>
        <div>intent {bundle.intentId}</div>
        <div>bundleHash {bundle.bundleHash.slice(0, 20)}…</div>
        {bundle.escrow?.lockTxHash && <div>lock <a href={txUrl(bundle.escrow.lockTxHash)} target="_blank" rel="noreferrer">{bundle.escrow.lockTxHash.slice(0, 16)}…</a></div>}
        {bundle.escrow?.releaseTxHash && <div>release <a href={txUrl(bundle.escrow.releaseTxHash)} target="_blank" rel="noreferrer">{bundle.escrow.releaseTxHash.slice(0, 16)}…</a></div>}
        {bundle.escrow?.refundTxHash && <div>refund <a href={txUrl(bundle.escrow.refundTxHash)} target="_blank" rel="noreferrer">{bundle.escrow.refundTxHash.slice(0, 16)}…</a></div>}
        {bundle.ratePin && <div>rate {bundle.ratePin.price} ({bundle.ratePin.verdict})</div>}
      </div>
      <ul style={{ fontSize: 12, paddingLeft: 18 }}>
        {checks.map((c) => <li key={c.leg}><span className="mono">{c.leg}: {c.status}</span></li>)}
      </ul>
      <p style={{ fontSize: 12 }}><a href={`/verify/${bundle.intentId}`}>Open full verification page →</a></p>
      {bundle.fixtures.length > 0 && <p style={{ fontSize: 12 }}>Fixtures: {bundle.fixtures.join(", ")}</p>}
    </div>
  );
}
