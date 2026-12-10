# T05 Spike — Reflector rate pin (2026-12-10) — LIVE READ OK

**Result: PASS (mainnet-read Pulse).** Read-only simulation; no funds, no keys.

Evidence (`pnpm spike:reflector`, 2026-12-10T09:45Z):
- Pulse USD contract `CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN` via `https://rpc.lightsail.network/`:
  - `assets()` → BTC, ETH, USDT, XRP, SOL, USDC, ADA, AVAX, DOT, MATIC, LINK, DAI, ATOM, XLM, UNI, EURC (all `Other` symbols).
  - `lastprice(Other:USDC)` → priceRaw `100014759069758`, decimals 14 → **1.00014759 USD**, feedTimestamp `1796895600`, verdict **FRESH**.
  - BTC $47,672.62, ETH $1,457.26 also FRESH (same tick).
- `https://soroban-mainnet.stellar.org` → fetch failed from this environment (endpoint unreachable here; Lightsail works).
- Testnet Beam `CAJ6ZBULX6AZA43GAO7EZ53ETTDGHS4LDHOZA6IQUQJ4XB4EYBJYGUUC`: `assets()` OK, `lastprice` fails `WasmVm UnexpectedSize` — Beam `lastprice(caller, asset)` has a different signature + prepaid access. Not used.

Thresholds: maxAge 3600s → FRESH; beyond → STALE (hold/refund); < −60s skew → FUTURE. Logic in `src/reflector/client.ts` `stalenessVerdict`, tested in `tests/integration/reflector.spike.test.ts`.

**Product decision:** RateGuard reads Pulse **mainnet-read** (public, free) by default — labeled `mainnet-read` in proof bundles, never claimed as testnet. If RPC env overrides point at testnet Pulse, same code path applies.

Sources: https://github.com/reflector-network/reflector-contract · https://github.com/reflector-network/contract-client-js
