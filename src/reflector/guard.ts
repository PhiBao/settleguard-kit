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
