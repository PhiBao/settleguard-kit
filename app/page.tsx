import Link from "next/link";
import * as fs from "node:fs";
import * as path from "node:path";
import { intentStore, type StoredIntent } from "@/intents/store";
import type { ProofBundle } from "@/intents/contracts";
import { IntentStrip, CreateIntentForm } from "@/ui/strips";
import { LegTimeline } from "@/ui/timeline";
import { ProofPanel } from "@/ui/proof-panel";

export const dynamic = "force-dynamic";

/** Fresh processes have an empty in-memory store; disk bundles (seed) are the durable demo ledger. */
function diskStored(): StoredIntent[] {
  try {
    const dir = path.join(process.cwd(), "proof");
    return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => {
      const b = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as ProofBundle;
      return { intent: b.intent, quote: b.quote, escrow: b.escrow, ratePin: b.ratePin, ratePinPost: b.ratePinPost, fixtures: b.fixtures };
    }).sort((a, b) => b.intent.createdAt.localeCompare(a.intent.createdAt));
  } catch { return []; }
}

/** Demo order: real Gaian-completed settlements first, then refunds, then the rest. */
function demoPriority(s: StoredIntent): number {
  if (s.intent.state === "SETTLED" && s.quote?.orderStatusLabel === "completed") return 0;
  if (s.intent.state === "SETTLED") return 1;
  if (s.intent.state === "REFUNDED") return 2;
  return 3;
}
function byDemo(a: StoredIntent, b: StoredIntent): number {
  return demoPriority(a) - demoPriority(b) || b.intent.createdAt.localeCompare(a.intent.createdAt);
}

export default async function Home({ searchParams }: { searchParams: Promise<{ selected?: string }> }) {
  const { selected } = await searchParams;
  await intentStore.hydrate();
  const fromStore = intentStore.list();
  const all = (fromStore.length > 0 ? fromStore : diskStored()).sort(byDemo);
  const active = all.find((s) => s.intent.id === selected) ?? all[0];

  return (
    <main style={{ maxWidth: 1320, margin: "0 auto", padding: "16px 20px 40px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, flexWrap: "wrap", borderBottom: "2px solid var(--ink)", paddingBottom: 10 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: ".04em", margin: "0 0 2px" }}>SETTLEGUARD <span className="mono" style={{ fontSize: 14, color: "var(--locked)" }}>KIT</span></h1>
          <div style={{ color: "var(--ink-soft)", fontSize: 13 }}>Escrow-guarded QR/bank settlement — Gaian quote → escrow lock → traceable fiat, or auto-refund.</div>
        </div>
        <nav className="mono" style={{ fontSize: 12 }}>
          <Link href="/intents">intents</Link> · <a href="/api/health">health</a>
        </nav>
      </header>

      <section style={{ marginTop: 16 }}>
        <CreateIntentForm />
      </section>

      {all.length === 0 ? (
        <section style={{ marginTop: 20, border: "1px dashed var(--rule-strong)", padding: 20, background: "var(--paper-raised)" }}>
          <strong>No guarded intents yet.</strong>
          <p style={{ marginBottom: 0 }}>Create one above with the pre-filled sandbox VietQR. You will see the Gaian quote, the escrow lock (exactly Gaian's <span className="mono">sendMax</span>), the signed payout, and a verification link. If the rate is stale or a provider fails, the intent is <strong>HELD</strong> with the exact reason — settlement is never faked.</p>
        </section>
      ) : (
        <section className="ledger-grid" style={{ marginTop: 20 }}>
          <div>
            <h2 style={{ fontSize: 14, marginTop: 0 }}>Settlement strips</h2>
            {all.map((s) => (
              <Link key={s.intent.id} href={`/?selected=${s.intent.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                <IntentStrip stored={s} selected={active?.intent.id === s.intent.id} />
              </Link>
            ))}
          </div>
          <div style={{ border: "1px solid var(--rule)", background: "var(--paper-raised)", padding: 16, borderRadius: "var(--radius-doc)" }}>
            <h2 style={{ fontSize: 14, marginTop: 0 }}>Active intent — leg timeline</h2>
            {active ? <LegTimeline stored={active} /> : <p>No active intent.</p>}
          </div>
          {active ? <ProofPanel stored={active} /> : <div />}
        </section>
      )}
      <footer className="mono" style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 24 }}>
        Gaian sandbox settlements are real (quote → signed payout → completed) · escrow is labeled native-hold until a Trustless key is configured · Reflector pins are mainnet-read public prices
      </footer>
    </main>
  );
}
