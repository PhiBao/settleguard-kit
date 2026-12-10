# SUBMISSION DRAFT — Build Your Bridge (Gate 3, nothing submitted)

> Copy fields from the live forms at submission time; founder confirms the few items marked below.

- **Project name:** SettleGuard Kit
- **One-sentence identity:** The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.
- **Main track:** Open / Builder Tools (Build Your Bridge pool)
- **Sponsored pool (Stellar Payments with Fystack & Gaian):** Gaian is integrated for real in the critical path (completed sandbox settlement). Claim decision = founder's at submission (confirm whether double-entry is allowed on the Passport form). Fystack deliberately dropped — not claimed.
- **Live app:** https://settleguard-kit.vercel.app (logged-out verified; create-intent settles live in ~30–50s)
- **Repo:** https://github.com/PhiBao/settleguard-kit (public; founder confirmed linked on Stellar Passport, Projects visible)
- **Proof:** `/verify/intent_930626b8-61e` (SETTLED: Gaian completed + Trustless contract + Soroban guard Settled) · `/verify/intent_2dd31696-d65` (REFUNDED via Trustless dispute) · `pnpm verify:proof` PASS
- **Demo video:** none recorded; event page lists no video requirement. If the form mandates one, founder decides format.

## Description (paste-ready)

SettleGuard Kit is the escrow-guarded QR/bank settlement kit for Stellar payments builders: a Gaian quote is pinned to a live Reflector rate (depeg/divergence holds fail closed), USDC collateral locks in a Trustless Work escrow, the payout settles on Stellar testnet, collateral releases on completion or refunds via dispute resolution at expiry, and every leg — Gaian IDs, escrow txs, Soroban guard attestation — lands in one hash-verified bundle a judge can re-check logged-out.

Live proof: the public app creates real settlements end to end; seeded bundles re-verify via `pnpm verify:proof` (Horizon + Gaian status + guard state). The Gaian orchestration is published as `packages/gaian-kit` with a 5-line quickstart.

## Sponsor write-ups

### Gaian (settlement leg — live)
Signed v2 client + sandbox user/KYC provisioning + quote (Stellar 148/USDC) + XLM path-payment order + exact-XDR signing + verify (branches on `data.status`) + poll to `completed`; Direct Bank quote/verify; raw-body HMAC webhooks with replay window + DB dedupe. Code: `packages/gaian-kit/src/*`, proof in `proof/*.json` + live app. DX feedback: gateway requires `X-Request-ID` (found by probe); 120s single-use quotes; identity needs a registered, market-approved user (nationality matters); verify returns HTTP 200 for pending/failed — branch on data.

### Trustless Work (escrow leg — live on v1)
v1 (dev/testnet) deploy→fund→approve→release and dispute→resolve refund, all 201 SUCCESS with contract IDs in bundles; v2 (beta) client also implemented (provisioned key is v1-scoped — beta returned AUTH_INVALID_CREDENTIAL). Semantics disclosed: USD C collateral locks at settlement amount, releases back to payer after Gaian completes, refunds via dispute resolver on expiry. Role separation: payer / server operator (approver, release signer, resolver) / beneficiary provider. Code: `src/escrow/client.ts`, `service.ts`; evidence `docs/spikes/escrow.md`.

### Reflector (rate truth — load-bearing)
Pulse `lastprice` pins before quote and before payout; depeg (>2% from $1) or movement (>1%) holds settlement before funds move. Both pins + verdicts are in every bundle. `src/reflector/guard.ts`.

### Stellar (rails + own Soroban guard)
Testnet payments/XDR signing throughout; own SettleGuard registry contract `CAQUUNYWLL4C3I3F74LWKXUIITC35DMIKY652SDD2QI2MUFVYIVE3WQI` (`contracts/settle-guard/`) attesting Locked→Settled/Refunded, read back live in `/verify` and `verify:proof`. Attestation only — custody stays in Trustless/native-hold, disclosed.

### Fystack — dropped deliberately
Client implemented + probed, no sandbox workspace; custody served by demo keys. Not claimed (`docs/spikes/fystack.md`).

### Stellar Passport — eligibility
Founder confirmed: builder profile with GitHub connected, this repo linked, Projects visible. Per-member profiles still to confirm at submission.

## Founder confirmations at submission
- [ ] Exact Dec 20 deadline hour/timezone on the Passport form
- [ ] Double-entry (Open + Sponsored Gaian pool) allowed?
- [ ] Video required? length/format/voice?
- [ ] Demo Day slot length/format
- [ ] Every teammate's Passport profile (same GitHub as connected on Rise In, if applicable)
