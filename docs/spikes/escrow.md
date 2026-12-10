# T04 Spike — Trustless Work escrow (final, 2026-12-10) — LIVE PASS (v1/dev)

**Result: PASS on v1 (dev.api.trustlesswork.com, Stellar Testnet) with the founder-provided key.**
The beta v2 API rejects this key (`401 AUTH_INVALID_CREDENTIAL`); the dev v1 API accepts it (read probe passes auth, `400` on misuse). Client supports both dialects, selected by base URL.

Live evidence (all 201 SUCCESS via `POST /helper/send-transaction`):
- Trial escrow `CBPRYAXWDOLVHJ5GALTYFHCKKK263XD5M6WRWA4XTPMEPMHW45XZXITS`: deploy → fund → approve → release.
- Product SETTLED bundle `intent_930626b8-61e`: contract `CA2JPDT34PKNGBRBKIXHUHRWPE6MESXFFZU2MWKWUCM2LKVCOA2CTNG4`, lock tx `11964fe6…`, release tx `4a8f9e53…`.
- Product REFUNDED bundle `intent_2dd31696-d65`: contract `CDXK6R46YLJFORIE4642M4WMR2MBPLSUCC47JNFNZRZ7O46CG5CVNH6U`, lock `ee0f8ec2…`, dispute+resolve refund `74519447…`.
- `pnpm verify:proof` re-finds every tx on Horizon.

Key API facts discovered live:
- Deploy field is `platformAddress` (docs table typo `plataformAddress` → 400).
- Server requires the platform/receiver wallets to hold the USDC trustline (testnet USDC issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`); the demo funder's testnet USDC float is topped up by an XLM→USDC strict-receive DEX swap when short (`ensureUsdcFloat`).
- v1 build responses carry `unsignedTransaction`; send responses carry `{status, message, contractId?}` with **no tx hash** — derive it from the signed XDR (`txHashOf`).
- Resolve-dispute distributions are objects `{address, amount}` (tuples fail validation).
- Refund requires dispute first: `POST /escrow/single-release/dispute-escrow {contractId, signer}` (signer ≠ resolver), then `POST .../resolve-dispute {contractId, disputeResolver, distributions:[{address, amount}]}` signed by the resolver.

Product integration (`src/escrow/client.ts` v1+v2, `src/escrow/service.ts`):
- Roles: payer=funder (platform + receiver of collateral return), operator=server escrow account (approver/releaseSigner/disputeResolver), serviceProvider=funder. Collateral semantics disclosed in README: USDC locks at settlement amount, releases back to payer after Gaian completes, refunds via dispute on expiry/failure.
- Reproduce: `pnpm tsx scripts/spike-trustless-v1.ts` (trial) or `pnpm spike:escrow` (service-level lock+release).
