"use client";

import { useState } from "react";
import type { StoredIntent } from "@/intents/store";
import type { IntentState } from "@/intents/contracts";

const STAMP: Record<IntentState, { label: string; bg: string; fg: string; glyph: string }> = {
  QUOTED: { label: "QUOTED", bg: "var(--proof-bg)", fg: "var(--proof)", glyph: "◇" },
  LOCKED: { label: "LOCKED", bg: "var(--locked-bg)", fg: "var(--locked)", glyph: "🔒" },
  VERIFYING: { label: "VERIFYING", bg: "var(--locked-bg)", fg: "var(--locked)", glyph: "…"},
  SETTLING: { label: "SETTLING", bg: "var(--locked-bg)", fg: "var(--locked)", glyph: "→" },
  SETTLED: { label: "SETTLED", bg: "var(--settled-bg)", fg: "var(--settled)", glyph: "✓" },
  REFUNDED: { label: "REFUNDED", bg: "var(--refunded-bg)", fg: "var(--refunded)", glyph: "↩" },
  HELD: { label: "HELD", bg: "var(--refunded-bg)", fg: "var(--refunded)", glyph: "⏸" },
};

export function StateStamp({ state }: { state: IntentState }) {
  const s = STAMP[state];
  return (
    <span role="status" aria-label={`State ${s.label}`} style={{ background: s.bg, color: s.fg, border: `1px solid ${s.fg}`, padding: "2px 8px", borderRadius: 2, fontSize: 11, fontWeight: 600, whiteSpace: "nowrap" }}>
      {s.glyph} {s.label}
    </span>
  );
}

export function IntentStrip({ stored, selected }: { stored: StoredIntent; selected?: boolean }) {
  const i = stored.intent;
  return (
    <div style={{
      border: "1px solid var(--rule)", borderLeft: selected ? "4px solid var(--proof)" : "4px solid var(--rule)",
      background: "var(--paper-raised)", padding: "10px 12px", marginBottom: 8, borderRadius: "var(--radius-doc)",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <strong>{i.amountFiat.toLocaleString()} {i.fiatCurrency}</strong>
        <StateStamp state={i.state} />
      </div>
      <div className="mono" style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 4, wordBreak: "break-all" }}>
        {i.id} · {i.kind} · expires {i.intentExpiresAt}
      </div>
      {i.holdReason && <div style={{ fontSize: 12, color: "var(--refunded)", marginTop: 4, wordBreak: "break-all" }}>held: {i.holdReason}</div>}
      <div style={{ marginTop: 6, fontSize: 12 }}>
        <a href={`/verify/${i.id}`}>verify bundle →</a>
      </div>
    </div>
  );
}

export function BankIntentForm() {
  const [acct, setAcct] = useState("1234567895");
  const [code, setCode] = useState("970418");
  const [amount, setAmount] = useState("80");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/intents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankAccount: acct, bankCode: code, bankCountry: "VN",
          amountFiat: Number(amount), fiatCurrency: "VND", idempotencyKey: crypto.randomUUID(),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error?.message ?? j?.error ?? `request failed (${res.status})`);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const inputStyle = { width: "100%", boxSizing: "border-box" as const, padding: 8, border: "1px solid var(--rule-strong)", borderRadius: "var(--radius-control)", background: "var(--paper)" };
  return (
    <form onSubmit={submit} style={{ border: "1px solid var(--rule)", background: "var(--paper-raised)", padding: 16, borderRadius: "var(--radius-doc)", marginTop: 16 }}>
      <h2 style={{ fontSize: 16, marginTop: 0 }}>Direct bank intent</h2>
      <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 0 }}>
        Gaian Direct Bank Transfer is production-only (no sandbox). Without Gaian keys this intent is held and labeled — never faked as paid.
      </p>
      <label style={{ display: "block", fontWeight: 600, marginBottom: 6 }} htmlFor="bank-acct">Bank account number</label>
      <input id="bank-acct" className="mono" style={inputStyle} value={acct} onChange={(e) => setAcct(e.target.value)} />
      <label style={{ display: "block", fontWeight: 600, margin: "10px 0 6px" }} htmlFor="bank-code">Bank code (BIN)</label>
      <input id="bank-code" className="mono" style={inputStyle} value={code} onChange={(e) => setCode(e.target.value)} />
      <label style={{ display: "block", fontWeight: 600, margin: "10px 0 6px" }} htmlFor="bank-amt">Amount (VND)</label>
      <input id="bank-amt" className="mono" style={{ ...inputStyle, width: 180 }} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" />
      <div style={{ marginTop: 12 }}>
        <button type="submit" disabled={busy} style={{ background: "var(--ink)", color: "var(--paper-raised)", border: "none", padding: "10px 18px", borderRadius: "var(--radius-control)", fontWeight: 600, cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Creating bank intent…" : "Create bank intent"}
        </button>
      </div>
      {error && <p style={{ color: "var(--refunded)", marginTop: 10 }}>{error}</p>}
    </form>
  );
}

const VIETQR = "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B";

export function CreateIntentForm() {
  const [qr, setQr] = useState(VIETQR);
  const [amount, setAmount] = useState("250000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/intents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrString: qr, amountFiat: Number(amount), idempotencyKey: crypto.randomUUID() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error?.message ?? j?.error ?? `request failed (${res.status})`);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ border: "1px solid var(--rule-strong)", background: "var(--paper-raised)", padding: 16, borderRadius: "var(--radius-doc)" }}>
      <label style={{ display: "block", fontWeight: 600, marginBottom: 6 }} htmlFor="qr">Payment QR string</label>
      <textarea id="qr" value={qr} onChange={(e) => setQr(e.target.value)} rows={3}
        className="mono" style={{ width: "100%", boxSizing: "border-box", fontSize: 12, padding: 8, border: "1px solid var(--rule-strong)", borderRadius: "var(--radius-control)", background: "var(--paper)" }} />
      <label style={{ display: "block", fontWeight: 600, margin: "10px 0 6px" }} htmlFor="amt">Amount (fiat minor)</label>
      <input id="amt" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric"
        className="mono" style={{ width: 180, padding: 8, border: "1px solid var(--rule-strong)", borderRadius: "var(--radius-control)", background: "var(--paper)" }} />
      <div style={{ marginTop: 12 }}>
        <button type="submit" disabled={busy}
          style={{ background: "var(--ink)", color: "var(--paper-raised)", border: "none", padding: "10px 18px", borderRadius: "var(--radius-control)", fontWeight: 600, cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Creating guarded intent…" : "Create guarded intent"}
        </button>
      </div>
      {error && <p style={{ color: "var(--refunded)", marginTop: 10 }}>{error}</p>}
      <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 10 }}>
        Sandbox VietQR pre-filled (fixture, labeled). The escrow lock funds Gaian's payout directly; if a provider fails the intent is held and says why — never faked.
      </p>
    </form>
  );
}
