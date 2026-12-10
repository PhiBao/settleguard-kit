import { Contract, TransactionBuilder, Account, nativeToScVal, scValToNative, xdr, rpc } from "@stellar/stellar-sdk";

/**
 * Reflector Pulse client (SEP-40): `lastprice(asset) -> Option<PriceData>`,
 * `decimals() -> u32`. Reads are public; simulate against Soroban RPC.
 * Asset enum: Vec[Symbol("Stellar"|"Other"), value]. PriceData: i128 price + u64 ts.
 * Source: https://github.com/reflector-network/reflector-contract
 */

export interface RatePin {
  contractId: string;
  network: "testnet" | "mainnet-read";
  rpcUrl: string;
  assetLabel: string;
  priceRaw: string; // i128 as decimal string (scaled by 10^decimals)
  decimals: number;
  price: number; // priceRaw / 10^decimals
  feedTimestamp: number; // unix seconds from PriceData
  fetchedAt: string; // ISO
}

export function assetScVal(assetSymbol: string, kind: "Other" | "Stellar" = "Other") {
  // Soroban enum encoding for tuple variants: Vec[Symbol(variant), value]
  return xdr.ScVal.scvVec([
    xdr.ScVal.scvSymbol(kind),
    kind === "Other" ? xdr.ScVal.scvSymbol(assetSymbol) : nativeToScVal(assetSymbol),
  ]);
}

export function stalenessVerdict(feedTimestampSec: number, nowSec: number, maxAgeSec: number): "FRESH" | "STALE" | "FUTURE" {
  const age = nowSec - feedTimestampSec;
  if (age < -60) return "FUTURE";
  return age <= maxAgeSec ? "FRESH" : "STALE";
}

async function simulateCall(rpcUrl: string, contractId: string, fn: string, args: xdr.ScVal[], passphrase = "Test SDF Network ; September 2015"): Promise<unknown> {
  const server = new rpc.Server(rpcUrl);
  const source = new Account("GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN", "0");
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: passphrase })
    .addOperation(contract.call(fn, ...args))
    .setTimeout(0)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`simulation error: ${sim.error}`);
  const retval = (sim as rpc.Api.SimulateTransactionSuccessResponse).result?.retval;
  if (!retval) throw new Error("no retval");
  return scValToNative(retval);
}

export async function readLastPrice(opts: {
  rpcUrl: string;
  contractId: string;
  network: "testnet" | "mainnet-read";
  assetSymbol?: string;
  passphrase?: string;
}): Promise<RatePin> {
  const assetSymbol = opts.assetSymbol ?? "XLM";
  const raw = await simulateCall(opts.rpcUrl, opts.contractId, "lastprice", [assetScVal(assetSymbol, "Other")]);
  const decimalsRaw = await simulateCall(opts.rpcUrl, opts.contractId, "decimals", []);
  const decimals = typeof decimalsRaw === "number" ? decimalsRaw : Number(decimalsRaw);
  // PriceData decodes as object {price, timestamp} or array depending on SDK; normalize.
  let priceRaw = ""; let feedTimestamp = 0;
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    if ("price" in r) { priceRaw = String(r.price); feedTimestamp = Number(r.timestamp); }
    else {
      const vals = Object.values(r);
      priceRaw = String(vals.find((v) => typeof v === "bigint" || typeof v === "number" || typeof v === "string") ?? "");
      feedTimestamp = Number(vals[vals.length - 1]);
    }
  }
  if (raw === null || raw === undefined || (typeof raw === "object" && Object.keys(raw as object).length === 0)) {
    throw new Error("lastprice returned None/empty for asset");
  }
  if (!priceRaw) throw new Error(`could not decode price from: ${JSON.stringify(raw)}`);
  const price = Number(BigInt(priceRaw)) / 10 ** decimals;
  return {
    contractId: opts.contractId, network: opts.network, rpcUrl: opts.rpcUrl,
    assetLabel: assetSymbol, priceRaw, decimals, price, feedTimestamp,
    fetchedAt: new Date().toISOString(),
  };
}

export async function readAssets(opts: { rpcUrl: string; contractId: string; networkPassphrase?: string }): Promise<unknown> {
  return simulateCall(opts.rpcUrl, opts.contractId, "assets", [], opts.networkPassphrase);
}

export async function readLastPriceByScVal(opts: {
  rpcUrl: string; contractId: string; network: "testnet" | "mainnet-read";
  asset: xdr.ScVal; assetLabel: string; networkPassphrase?: string;
}): Promise<RatePin> {
  const raw = await simulateCall(opts.rpcUrl, opts.contractId, "lastprice", [opts.asset], opts.networkPassphrase);
  const decimalsRaw = await simulateCall(opts.rpcUrl, opts.contractId, "decimals", [], opts.networkPassphrase);
  const decimals = typeof decimalsRaw === "number" ? decimalsRaw : Number(decimalsRaw);
  let priceRaw = ""; let feedTimestamp = 0;
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    if ("price" in r) { priceRaw = String(r.price); feedTimestamp = Number(r.timestamp); }
    else {
      const vals = Object.values(r);
      priceRaw = String(vals.find((v) => typeof v === "bigint" || typeof v === "number" || typeof v === "string") ?? "");
      feedTimestamp = Number(vals[vals.length - 1]);
    }
  }
  if (raw === null || raw === undefined || (typeof raw === "object" && Object.keys(raw as object).length === 0)) {
    throw new Error("lastprice returned None/empty for asset");
  }
  if (!priceRaw) throw new Error(`could not decode price from: ${JSON.stringify(raw)}`);
  const price = Number(BigInt(priceRaw)) / 10 ** decimals;
  return {
    contractId: opts.contractId, network: opts.network, rpcUrl: opts.rpcUrl,
    assetLabel: opts.assetLabel, priceRaw, decimals, price, feedTimestamp,
    fetchedAt: new Date().toISOString(),
  };
}

/** Pulse USD contract from Reflector docs example (mainnet). */
export const REFLECTOR_PULSE_USD_MAINNET = "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN";
/** Beam oracle on Testnet from @reflector/contract-client README (prepaid access required for reads). */
export const REFLECTOR_BEAM_TESTNET = "CAJ6ZBULX6AZA43GAO7EZ53ETTDGHS4LDHOZA6IQUQJ4XB4EYBJYGUUC";
export const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";
