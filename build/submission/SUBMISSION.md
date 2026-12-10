# SUBMISSION DRAFT — Build Your Bridge Hackathon (Gate 3, do not submit yet)

> **Status: DRAFT for founder review. Nothing has been submitted.**
> Live form fields must be copied from the Rise In + Stellar Passport forms at submission time (agent has no logged-in access) — fields marked `CONFIRM-FROM-FORM` below.

## Project fields (ready to paste)

- **Project name:** SettleGuard Kit
- **One-sentence identity:** The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.
- **Track:** Open / Builder Tools (Build Your Bridge track, $1,100 pool)
- **Sponsored pool (Stellar Payments with Fystack & Gaian):** NOT CLAIMED — Gaian integration is implemented and probed live, but a real Gaian settlement was not executed (no sandbox tenant keys in build env). Claim only if keys are provided, seed re-runs to a true fiat SETTLED bundle, and organizers confirm double-entry. See `docs/spikes/gaian.md`.
- **Partner/ecosystem tools used:** Reflector (live), Stellar/Soroban (live testnet), Gaian (implemented, key-gated), Trustless Work (implemented, key-gated; native-hold fallback labeled), Fystack DROPPED (`docs/spikes/fystack.md`).
- **Live app URL:** CONFIRM-FROM-FORM — deploy `vercel.json` project, set `NEXT_PUBLIC_APP_URL`, paste URL. Local equivalent: `pnpm dev` → `http://localhost:3000`.
- **Repo URL:** CONFIRM-FROM-FORM — push this repo public to GitHub, link on Stellar Passport (one teammate, Projects visibility ON).
- **Demo video:** NONE RECORDED — event page mentions no video requirement. If the live form requires one, founder decides format at Gate 3 (do not auto-record).
- **Team / members:** CONFIRM-FROM-FORM — every member needs Stellar Passport builder profile with the same GitHub as Rise In (auto-DQ otherwise).

## Project description (paste-ready)

SettleGuard Kit is the escrow-guarded QR/bank settlement kit for Stellar payments builders: a Gaian quote is pinned to a live Reflector rate, funds lock in escrow on Stellar, and the intent settles or auto-refunds at expiry — every leg in one judge-openable proof bundle (`/verify/<intentId>`, `pnpm verify:proof` Horizon-checks each tx).

Built: signed Gaian v2 gateway (+direct-bank, verified webhooks), Trustless Work v2 client (build→sign→submit) with a labeled Stellar-native escrow-hold fallback, Reflector rate guard (stale = hold), deterministic intent state machine, exactly-once expiry refunds, settlement-ledger UI, tests/e2e.

Live proof today: Stellar testnet lock/release/refund txs + Reflector mainnet-read pins (see `proof/*.json`). Honest limits: Gaian fiat settlement and Trustless USDC escrow are implemented but key-gated in the build environment (spike docs record live gateway probes: Gaian 400→500 after X-Request-ID fix; Trustless 401 AUTH_INVALID_FORMAT) — intents without keys are HELD and labeled, never faked as settled fiat.

## Sponsor write-ups (paste per partner field, CONFIRM-FROM-FORM)

### Gaian — what we integrated and why
Signed v2 client (`X-Gaian-*` HMAC, canonical JSON, `X-Request-ID`): Parse-QR, Create Quote (Stellar chainId 148/USDC), Place Order, Verify (branches on `data.status`), Status polling, Direct Bank quote/verify, and a raw-body HMAC webhook receiver with replay window + delivery dedupe. Why: Gaian is the settlement last mile (QR/bank → fiat); without it there is no payout. DX feedback: the gateway requires `X-Request-ID` (undocumented as required — found by live probe, `docs/spikes/gaian.md`); quote TTL is 120s, so kits must lock escrow fast or re-quote. Status: sandbox tenant keys not available in build env → settlement leg held-labeled, never faked.

### Trustless Work — what we integrated and why
Core API v2 client: deploy/fund/release unsigned builders + local exact-XDR signing + send-transaction (`src/escrow/client.ts`). Why: escrow is the trust leg — funds lock before payout and refund on expiry without custody. DX feedback: v2 beta (testnet) vs v1 (mainnet) split is clear in docs; `admin` must be distinct from all other roles (a sharp edge we encode in code). Status: beta key not available in build env → labeled Stellar-native hold fallback with real testnet txs (`docs/spikes/escrow.md`).

### Reflector — what we integrated and why
Pulse `lastprice`/`decimals`/`assets` reads (SEP-40) with staleness verdicts; every quote is pinned to feed ID/value/timestamp and stale feeds hold settlement. Why: quoted FX must be on-chain truth, not a hardcoded number. Status: LIVE (mainnet-read via Lightsail RPC; testnet Beam signature differs — documented in spike).

### Fystack — dropped, deliberately
Signed client implemented and probed (400 uuid4 validation on dummy key), then DROPPED per plan: no sandbox credentials existed and MVP custody is served by the demo funder wallet. We do not claim Fystack. Re-activation path is one spike rerun (`docs/spikes/fystack.md`).

### Stellar Passport — eligibility
Every member: Passport builder profile + same GitHub as Rise In; repo public + linked (Projects ON). CONFIRM-FROM-FORM at submission.

## CONFIRM-FROM-FORM checklist for founder at submission
- [ ] Exact field list/order from live Rise In + Passport forms
- [ ] Submission deadline hour + timezone (assumed Dec 20, 23:59 GMT-3)
- [ ] Double-entry (Open + Sponsored) allowed? (Only claim sponsored if YES + Gaian keys run live)
- [ ] Video required? length/resolution/voice rules?
- [ ] Demo Day slot length/format (live 4-min assumed)
- [ ] Fresh-build / prior-work / AI-disclosure clauses (conservative disclosure in README)
