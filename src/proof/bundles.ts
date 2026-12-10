import crypto from "node:crypto";
import type { ProofBundle } from "@/intents/contracts";
import { rateDivergence } from "@/reflector/guard";
import type { StoredIntent } from "@/intents/store";
import { ProofBundleSchema } from "@/intents/contracts";

/** Canonical JSON: recursively sorted keys, compact. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function computeBundleHash(input: Omit<ProofBundle, "bundleHash">): string {
  return crypto.createHash("sha256").update(canonicalJson(input)).digest("hex");
}

export function missingLegs(stored: StoredIntent): string[] {
  const missing: string[] = [];
  if (!stored.quote?.quoteId) missing.push("quote");
  if (!stored.escrow?.lockTxHash) missing.push("escrow-lock");
  if (!stored.ratePin) missing.push("rate-pin");
  return missing;
}

export function buildBundle(stored: StoredIntent, opts?: { fixtures?: string[] }): ProofBundle {
  const createdAt = new Date().toISOString();
  const base: Omit<ProofBundle, "bundleHash"> = {
    intentId: stored.intent.id,
    createdAt,
    intent: stored.intent,
    quote: stored.quote,
    escrow: stored.escrow,
    ratePin: stored.ratePin,
    ratePinPost: stored.ratePinPost,
    fixtures: opts?.fixtures ?? stored.fixtures ?? [],
    staleLegs: missingLegs(stored),
  };
  const bundleHash = computeBundleHash(base);
  return ProofBundleSchema.parse({ ...base, bundleHash });
}

export interface LegCheck { leg: string; status: "VERIFIED" | "PRESENT_UNVERIFIED" | "MISSING" | "TAMPERED"; detail: string }

export function verifyBundleShape(bundle: ProofBundle): LegCheck[] {
  const { bundleHash, ...rest } = bundle;
  const recomputed = computeBundleHash(rest);
  const checks: LegCheck[] = [];
  checks.push({
    leg: "bundle-hash",
    status: recomputed === bundleHash ? "VERIFIED" : "TAMPERED",
    detail: recomputed === bundleHash ? `sha256 matches (${bundleHash.slice(0, 12)}…)` : `hash mismatch recomputed=${recomputed.slice(0, 12)}… stored=${bundleHash.slice(0, 12)}…`,
  });
  checks.push({ leg: "quote", status: bundle.quote?.quoteId ? "PRESENT_UNVERIFIED" : "MISSING", detail: bundle.quote?.quoteId ? `Gaian quoteId=${bundle.quote.quoteId} orderId=${bundle.quote.orderId ?? "-"} status=${bundle.quote.orderStatusLabel ?? "-"}` : "no Gaian quote recorded" });
  checks.push({ leg: "escrow-lock", status: bundle.escrow?.lockTxHash ? "PRESENT_UNVERIFIED" : "MISSING", detail: bundle.escrow?.lockTxHash ? `${bundle.escrow.mode} lock tx=${bundle.escrow.lockTxHash} (verify script checks Horizon)` : "no escrow lock tx" });
  if (bundle.escrow?.refundTxHash || bundle.escrow?.releaseTxHash) {
    checks.push({ leg: "escrow-terminal", status: "PRESENT_UNVERIFIED", detail: `release=${bundle.escrow.releaseTxHash ?? "-"} refund=${bundle.escrow.refundTxHash ?? "-"}` });
  }
  checks.push({ leg: "rate-pin", status: bundle.ratePin ? "PRESENT_UNVERIFIED" : "MISSING", detail: bundle.ratePin ? `${bundle.ratePin.network} ${bundle.ratePin.assetLabel} price=${bundle.ratePin.price} verdict=${bundle.ratePin.verdict}` : "no Reflector pin" });
  if (bundle.ratePin && bundle.ratePinPost) {
    const div = rateDivergence(bundle.ratePin, bundle.ratePinPost);
    checks.push({ leg: "rate-divergence", status: div.blocked ? "MISSING" : "PRESENT_UNVERIFIED", detail: div.blocked ? `BLOCKED (would hold): ${div.reason}` : `pass: ${div.reason}` });
  }
  return checks;
}
