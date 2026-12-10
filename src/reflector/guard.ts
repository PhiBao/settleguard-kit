import { xdr } from "@stellar/stellar-sdk";
import { readLastPriceByScVal, stalenessVerdict, REFLECTOR_PULSE_USD_MAINNET, MAINNET_PASSPHRASE } from "./client";
import type { RatePin as ContractRatePin, RateVerdict } from "@/intents/contracts";

/**
 * RateGuard: pin a Reflector price to an intent and decide settle-ability.
 * Default: Pulse mainnet-read via Lightsail RPC (public, proven in T05).
 * Labeled `mainnet-read` in every pin; never presented as testnet.
 */
export interface RateGuardResult {
  pin: ContractRatePin | null;
  verdict: RateVerdict;
  allowedToSettle: boolean;
  reason: string;
}

export async function fetchRatePin(opts?: {
  rpcUrl?: string;
  contractId?: string;
  assetSymbol?: string;
  maxAgeSec?: number;
  nowSec?: number;
}): Promise<RateGuardResult> {
  const rpcUrl = opts?.rpcUrl ?? process.env.REFLECTOR_RPC_URL ?? "https://rpc.lightsail.network/";
  const contractId = opts?.contractId ?? process.env.REFLECTOR_CONTRACT_ID ?? REFLECTOR_PULSE_USD_MAINNET;
  const assetSymbol = opts?.assetSymbol ?? "USDC";
  const maxAgeSec = opts?.maxAgeSec ?? 3600;
  const nowSec = opts?.nowSec ?? Math.floor(Date.now() / 1000);
  const isMainnetRead = rpcUrl.includes("lightsail") || contractId === REFLECTOR_PULSE_USD_MAINNET;
  try {
    const raw = await readLastPriceByScVal({
      rpcUrl, contractId,
      network: isMainnetRead ? "mainnet-read" : "testnet",
      asset: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(assetSymbol)]),
      assetLabel: `Other:${assetSymbol}`,
      networkPassphrase: isMainnetRead ? MAINNET_PASSPHRASE : undefined,
    });
    const verdict = stalenessVerdict(raw.feedTimestamp, nowSec, maxAgeSec);
    const pin: ContractRatePin = { ...raw, verdict, maxAgeSec };
    return {
      pin, verdict,
      allowedToSettle: verdict === "FRESH",
      reason: verdict === "FRESH"
        ? `feed ${raw.feedTimestamp} within ${maxAgeSec}s (price ${raw.price})`
        : `feed verdict ${verdict} (feedTs=${raw.feedTimestamp} now=${nowSec} maxAge=${maxAgeSec}s)`,
    };
  } catch (e) {
    return {
      pin: null, verdict: "STALE", allowedToSettle: false,
      reason: `rate fetch failed, failing closed: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export function guardDecision(pin: { verdict: RateVerdict } | null): { allowedToSettle: boolean; reason: string } {
  if (!pin) return { allowedToSettle: false, reason: "no rate pin (missing oracle read fails closed)" };
  return pin.verdict === "FRESH"
    ? { allowedToSettle: true, reason: "rate FRESH" }
    : { allowedToSettle: false, reason: `rate ${pin.verdict}; settle blocked` };
}

export interface DivergenceResult { blocked: boolean; reason: string }

/**
 * Load-bearing Reflector gate: settlement is blocked when the pinned stablecoin
 * depegs from $1 or moves beyond threshold between the pre-quote pin and the
 * pre-payment pin. Without Reflector this check cannot be answered at all.
 */
export function rateDivergence(
  pre: ContractRatePin,
  post: ContractRatePin,
  opts?: { depegThreshold?: number; moveThreshold?: number },
): DivergenceResult {
  const depegThreshold = opts?.depegThreshold ?? 0.02;
  const moveThreshold = opts?.moveThreshold ?? 0.01;
  if (pre.verdict !== "FRESH" || post.verdict !== "FRESH") {
    return { blocked: true, reason: `pin not FRESH (pre=${pre.verdict} post=${post.verdict})` };
  }
  for (const [label, pin] of [["pre", pre], ["post", post]] as const) {
    if (pin.assetLabel.includes("USDC") && Math.abs(pin.price - 1) > depegThreshold) {
      return { blocked: true, reason: `${label} USDC depeg: price=${pin.price} deviates >${depegThreshold * 100}% from $1` };
    }
  }
  if (pre.price !== 0) {
    const move = Math.abs(post.price / pre.price - 1);
    if (move > moveThreshold) {
      return { blocked: true, reason: `rate moved ${(move * 100).toFixed(3)}% between pins (pre=${pre.price} post=${post.price}); exceeds ${moveThreshold * 100}%` };
    }
  }
  return { blocked: false, reason: `stable (pre=${pre.price} post=${post.price})` };
}
