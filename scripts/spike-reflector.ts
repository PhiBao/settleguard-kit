/**
 * T05 spike: live Reflector reads (public, no keys).
 * Enumerates assets() on Pulse mainnet (lightsail + stellar.org RPCs), then
 * lastprice() for each returned asset. Read-only simulation; no funds move.
 * Run: pnpm spike:reflector
 */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { xdr } from "@stellar/stellar-sdk";
import { readAssets, readLastPriceByScVal, stalenessVerdict, REFLECTOR_PULSE_USD_MAINNET, REFLECTOR_BEAM_TESTNET, MAINNET_PASSPHRASE } from "../src/reflector/client";

function toScVal(asset: unknown): xdr.ScVal | null {
  if (!Array.isArray(asset) || asset.length !== 2) return null;
  const [kind, value] = asset as [string, string];
  if (kind === "Other") return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(String(value))]);
  if (kind === "Stellar") return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Stellar"), xdr.ScVal.scvSymbol(String(value))]);
  return null;
}
const labelOf = (a: unknown) => Array.isArray(a) ? a.join(":") : String(a);

async function main() {
  console.log(JSON.stringify({ spike: "reflector", at: new Date().toISOString() }));
  const targets = [
    { label: "mainnet-pulse/lightsail", rpcUrl: "https://rpc.lightsail.network/", contractId: REFLECTOR_PULSE_USD_MAINNET, network: "mainnet-read" as const, passphrase: MAINNET_PASSPHRASE },
    { label: "mainnet-pulse/stellar.org", rpcUrl: "https://soroban-mainnet.stellar.org", contractId: REFLECTOR_PULSE_USD_MAINNET, network: "mainnet-read" as const, passphrase: MAINNET_PASSPHRASE },
    { label: "testnet-beam/stellar.org", rpcUrl: "https://soroban-testnet.stellar.org", contractId: process.env.REFLECTOR_CONTRACT_ID || REFLECTOR_BEAM_TESTNET, network: "testnet" as const, passphrase: undefined },
  ];
  let ok = false;
  for (const t of targets) {
    let assets: unknown;
    try {
      assets = await readAssets({ rpcUrl: t.rpcUrl, contractId: t.contractId, networkPassphrase: t.passphrase });
      console.log(JSON.stringify({ target: t.label, step: "assets", result: "OK", assets: Array.isArray(assets) ? assets.map(labelOf) : assets }));
    } catch (e) {
      console.log(JSON.stringify({ target: t.label, step: "assets", result: "FAIL", error: String(e).slice(0, 250) }));
      continue;
    }
    const list = Array.isArray(assets) ? assets.slice(0, 6) : [];
    for (const a of list) {
      const scv = toScVal(a);
      if (!scv) continue;
      try {
        const pin = await readLastPriceByScVal({ rpcUrl: t.rpcUrl, contractId: t.contractId, network: t.network, asset: scv, assetLabel: labelOf(a), networkPassphrase: t.passphrase });
        const verdict = stalenessVerdict(pin.feedTimestamp, Math.floor(Date.now() / 1000), 3600);
        console.log(JSON.stringify({ target: t.label, step: "lastprice", asset: labelOf(a), result: "OK", pin, verdict }));
        ok = true;
      } catch (e) {
        console.log(JSON.stringify({ target: t.label, step: "lastprice", asset: labelOf(a), result: "FAIL", error: String(e).slice(0, 250) }));
      }
    }
  }
  console.log(JSON.stringify({ result: ok ? "LIVE_READ_OK" : "FAIL_ALL_CANDIDATES" }));
  if (!ok) process.exit(1);
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e) })); process.exit(1); });
