# SUBMISSION DRAFT — Build Your Bridge (Gate 3, nothing submitted)

> Live form fields must be copied from Rise In + Passport at submission time; items marked `CONFIRM-FROM-FORM`.

- **Project name:** SettleGuard Kit
- **One-sentence identity:** The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.
- **Main track:** Open / Builder Tools (Build Your Bridge $1,100 pool)
- **Sponsored pool (Stellar Payments with Fystack & Gaian):** Gaian integration is REAL and in the critical path (sandbox settlement `completed` on the live app). Claim decision = founder's; `CONFIRM-FROM-FORM` whether double-entry is allowed. Fystack was deliberately dropped, not claimed.
- **Live app URL:** https://settleguard-kit.vercel.app (logged-out verified: `/`, `/api/health`, `/verify/*`, favicon all 200)
- **Repo URL:** https://github.com/PhiBao/settleguard-kit (public, continuous T01–T24+ history)
- **Passport:** founder confirmed linked on builder profile with Projects visible (same GitHub as Rise In)
- **Demo video:** none recorded; no video rule found on event page. If form requires one, founder decides at Gate 3.
- **Team members:** `CONFIRM-FROM-FORM` (all must have Passport profiles)

## Project description (paste-ready)

SettleGuard Kit is the escrow-guarded QR/bank settlement kit for Stellar payments builders: a Gaian quote is pinned to a live Reflector rate, funds lock in escrow on Stellar testnet, and the intent settles or auto-refunds at expiry — every leg in one judge-openable proof bundle (`/verify/<intentId>`, `pnpm verify:proof` re-checks hashes, Horizon txs and Gaian status).

Built: signed Gaian v2 gateway + sandbox user/KYC orchestration + real Stellar XDR payment + verify/poll; Trustless Work v2 client (build→sign→submit) with a labeled Stellar-native escrow-hold fallback (no beta key); Reflector rate guard (stale = hold); deterministic intent state machine, exactly-once expiry refunds via Cloudflare cron; settlement-ledger UI; proof bundles and live seed.

Live proof: `proof/intent_fbde5851-3f7.json` — Gaian quote/order/`completed` with Stellar chain tx, escrow lock and release; `proof/intent_ff70608a-080.json` — real expiry refund. Both verified by `pnpm verify:proof` → PASS. The public app can create a real settlement in ~27 seconds.

## Sponsor write-ups

### Gaian — REAL settlement (critical path)
Signed v2 client (`X-Gaian-*` HMAC, canonical JSON, required `X-Request-ID`): Parse-QR, Create Quote (Stellar chainId 148/USDC), Place Order with `sourceAsset: "XLM"`, sign the returned unsigned Stellar XDR exactly as returned, submit via Horizon testnet, Verify (branches on `data.status`), poll to terminal; plus sandbox user + wallet + KYC provisioning, a raw-body HMAC webhook receiver with replay window and delivery dedupe, and Direct Bank quote/verify (production-only path implemented). Code: `src/gaian/client.ts`, `gateway.ts`, `settlement.ts`, `bank.ts`, `app/api/gaian/webhook/route.ts`, proof IDs in `proof/*.json`.
DX feedback: gateway silently requires `X-Request-ID` (found by probe); quote TTL is 120s and single-use, kits must lock escrow fast; identity requires exactly one of userId/email/walletAddress and a registered+market-approved user (sandbox KYC needs a non-blocked nationality); `POST /orders/{id}/verify` returns HTTP 200 even for pending/failed — must branch on `data.status`.
Live result: `status 10 completed`, verified again by `pnpm verify:proof`.

### Trustless Work — implemented, key-gated
v2 client: deploy/fund/release unsigned builders, exact-XDR local signing, send-transaction; escrow service lock/release/refund. DX: v1 mainnet vs v2 beta testnet split; `admin` must differ from every other role. Without a beta API key the app uses a labeled Stellar-native escrow hold with real txs (`docs/spikes/escrow.md`). Not falsely claimed as Trustless escrow.

### Reflector — LIVE
Pulse `lastprice`/`decimals`/`assets` (SEP-40) with staleness verdicts; every pin carries feed ID/value/timestamp and stale means HELD. DX: mainnet Pulse via `rpc.lightsail.network` works; mainnet `soroban-mainnet.stellar.org` was unreachable from this env; testnet Beam requires prepaid access/caller signature. Docs: `docs/spikes/reflector.md`.

### Stellar
Real testnet escrow lock/release/refund txs and Gaian XDR payment, memo-bound, Horizon-verifiable.

### Fystack — dropped deliberately
Signed client + live probe (400 uuid4 validation), no sandbox workspace; custody served by demo funder. Not claimed (`docs/spikes/fystack.md`).

## CONFIRM-FROM-FORM at submission
- [ ] Exact field list/order on live forms
- [ ] Deadline hour + timezone (assumed Dec 20, 23:59 GMT-3)
- [ ] Double-entry allowed → claim sponsored pool only if YES
- [ ] Video required? format/length/voice rules?
- [ ] Demo Day slot length/format (4-min live assumed)
- [ ] Fresh-build / AI-disclosure clauses (README Provenance covers AI)
