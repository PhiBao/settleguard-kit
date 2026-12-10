# SettleGuard Kit

**The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.**

Local app: `http://localhost:3000` (`pnpm dev`) · Public deployment: pending founder Vercel link at submission (config in `vercel.json`) — no keys needed from judges either way.

**Try it in 60 seconds**

1. Run `pnpm install && pnpm tsx scripts/seed-demo.ts` — watch two live Stellar **testnet** flows print tx hashes (one escrow release, one expiry refund). Secrets are generated into gitignored `.env.local`, never printed.
2. Open `/` — the settlement ledger shows the two seeded intents (`SETTLED` release-path demo + `REFUNDED`), or press **Create guarded intent** with the pre-filled sandbox VietQR.
3. Open a **verify bundle** link (or `/verify/<intentId>`) and click the Stellar Explorer tx links. Then run `pnpm verify:proof` — it re-checks every bundle hash and confirms each tx exists on Horizon testnet.

**Most important proof (open these first)**

- Live bundles: [`proof/intent_d48fe020-7f1.json`](proof/intent_d48fe020-7f1.json) (SETTLED — escrow release, see fixture disclosure) · [`proof/intent_e95e5042-c93.json`](proof/intent_e95e5042-c93.json) (REFUNDED — expiry)
- Explorer txs are linked inside each bundle and on `/verify/<intentId>` (testnet).
- Reflector spike (live price): [`docs/spikes/reflector.md`](docs/spikes/reflector.md) · Gaian/Trustless/Fystack spike evidence: [`docs/spikes/`](docs/spikes/)
- `pnpm verify:proof` → `{"result":"PASS"}` with Horizon-found txs (see Verification below).

---

## Product

- **What:** A settlement kit/SDK + reference app that binds a Gaian QR/bank quote to a Stellar escrow lock, pins the quote to a Reflector rate, and leaves one judge-openable proof bundle. If the quote expires, escrow refunds automatically.
- **Who:** A solo Stellar dev in Istanbul/Lima/Manila adding merchant QR payouts who today loses quote state between the Gaian sandbox and a block explorer.
- **Problem:** Gaian v2 is quote-first and multi-step (`parseQr → quote → order → verify → status`, quote TTL 120s). Devs hand-roll HMAC signing, spreadsheet quote IDs, and manually hunt txs. Expired quotes become support tickets.
- **Value:** One guarded intent = locked funds + countdown + automatic refund + one verification URL.
- **Why now:** Gaian v2 single signed gateway + sandbox, Trustless Work v2 escrow API, Reflector Pulse feeds, and seedless Stellar rails all exist simultaneously — composable in days.

## User Experience

- **First action:** Press *Create guarded intent* (sandbox VietQR pre-filled, labeled fixture).
- **Activation:** Quote leg + escrow lock tx + rate pin appear on the intent strip; refund is armed.
- **Workflow:** `QUOTED → LOCKED → VERIFYING → SETTLING → SETTLED | REFUNDED | HELD` (`src/intents/machine.ts`).
- **Differentiation:** Escrow is the settlement state machine, not an add-on. Settlement-ledger UI (strips + leg timeline + proof panel), not a dashboard.

## Innovation

Loss-proof settlement state: quote-bound escrow with automatic expiry refund and independently openable proof, assembled from existing rails (Gaian settlement, Trustless escrow, Reflector pricing, Stellar settlement). Remove any leg and settlement is unproven — that necessity is the design.

## Hackathon Relevance

- **Track:** Open / Builder Tools (Build Your Bridge $1,100 pool). Sponsored Stellar Payments pool is **not claimed**: Gaian sandbox credentials were unavailable in the build environment, so a *real* Gaian settlement was not executed (see Verification — we do not fake it).
- **Judging fit:** Working demo (`seed-demo` + ledger), clear README (this file), real problem (lost quote state / expired-quote refunds).

### Sponsor integration map (exact files)

| Sponsor | Job in product | Code (file:line) | Live status |
|---|---|---|---|
| **Gaian** | Settlement leg: Parse-QR / Quote / Order / Verify / Status + Direct Bank quote/verify; HMAC signing server-side | `src/gaian/client.ts:17` `signGaianRequest`, `:53` `GaianClient`; `src/gaian/gateway.ts:48` parseQr, `:54` createQuote, `:60` placeOrder, `:66` verifyOrder (branches on `data.status`); `src/gaian/bank.ts` direct bank; webhook verify `src/gaian/gateway.ts:86`, route `app/api/gaian/webhook/route.ts:31` | **Implemented for real; BLOCKED_NO_KEYS in this env** (`docs/spikes/gaian.md` — gateway probed live, `X-Request-ID` bug found+fixed). Intents HELD `GAIAN_NOT_CONFIGURED` until sandbox keys set. |
| **Trustless Work** | Trust leg: escrow deploy/fund/release (v2 build→sign→submit) | `src/escrow/client.ts:36` `signXdrExactly`, `:70` deployEscrow, `:80` fundEscrow, `:85` releaseFunds, `:90` sendTransaction; `src/escrow/service.ts:134` lock (trustless branch) | **Implemented; BLOCKED_NO_KEYS** (`docs/spikes/escrow.md` — beta endpoint probed `401 AUTH_INVALID_FORMAT`). Fallback below is labeled everywhere. |
| **Reflector** | Rate truth: Pulse `lastprice` pin + staleness gate (stale = hold, never settle blind) | `src/reflector/client.ts:89` `readLastPriceByScVal`, `:30` `stalenessVerdict`; `src/reflector/guard.ts:17` `fetchRatePin` | **LIVE** — Pulse mainnet-read via Lightsail RPC; USDC ≈ $1.0001 FRESH at seed time (`docs/spikes/reflector.md`). Labeled `mainnet-read` in bundles. |
| **Stellar / Soroban** | Settlement rails: real testnet payments, memos, Horizon proof | `src/escrow/service.ts:78` EscrowService, `:134` lock, `:177` release, `:193` refund; `HorizonPaymentSender.payXlm` | **LIVE on testnet** — lock/release/refund txs in `proof/*.json`, verified via Horizon. |
| **Fystack** | Custody (conditional) | `src/custody/client.ts:11` `computeFystackSignature` | **DROPPED** — `docs/spikes/fystack.md` (no sandbox creds; endpoint probed). Not claimed. Demo custody = testnet funder wallet. |

**Native-hold fallback (disclosed):** Without a Trustless API key, `EscrowService` uses a Stellar-native escrow hold (payer → dedicated escrow account → payee/payer, memo-bound, real txs). Bundles label it `native-hold` with fixture `native-hold-xlm-demo-asset`. It never impersonates Trustless Work.

## Provenance

- **Built during this hackathon (Dec 8–20 window):** all code in this repo (see `git log` — one commit per task T01–T24). New code: Gaian/Trustless/Reflector/Fystack clients, intent engine + state machine, escrow service + expiry worker, proof bundles, ledger UI, seed/verify scripts, tests.
- **Reused (libraries/rails):** Next.js/React, `@stellar/stellar-sdk`, Zod, Drizzle/pg, Vitest/Playwright; Trustless Work escrow contracts/API (when keyed), Reflector Pulse contracts, Stellar testnet + friendbot.
- **AI tools:** An AI coding agent (Muse-class model via OpenCode) assisted with research synthesis, spec/build-package authoring, and implementation under founder direction and gate approvals (Gate 1 direction, Gate 2 build approval). No AI model runs inside the product (deterministic money state by design).

## Architecture

```
QR/bank input → Quote (Gaian) + RatePin (Reflector) → Escrow lock (Trustless/native-hold, Stellar tx)
→ Order + Verify + Status poll (Gaian) → Release (SETTLED) or TTL expiry → Refund (REFUNDED)
→ ProofBundle + /verify/<intentId>
```

- Backend required (AGENTS.md §9): HMAC/API secrets server-side, signed webhooks, quote orchestration, expiry worker (Vercel Cron → `/api/cron/expire`), persistent intents/proofs.
- Runtime: TypeScript + Next.js 15 (App Router) + Postgres (Neon in prod; in-memory + disk bundles locally) + Vercel. Rust/Soroban policy glue only if Trustless SDK proves insufficient (not needed for MVP paths built).
- Key modules: `src/gaian gateway+bank`, `src/escrow service`, `src/reflector guard`, `src/intents machine/service/store/expiry`, `src/proof bundles`.
- Diagrams: `docs/architecture.svg`, `docs/state-machine.svg`, `docs/verification.svg` (editable sources; PNG renders alongside).

![Architecture — where money can get lost](docs/architecture.png)

![State machine — guards and expiry refund](docs/state-machine.png)

![Verification — bundle, checks, /verify page](docs/verification.png)

## Running

Prereqs: Node 22+, pnpm 10+ (11 works), optional Docker for Postgres.

```bash
pnpm install
cp .env.example .env.local   # fill provider keys server-side; never commit .env.local
pnpm dev                     # http://localhost:3000
pnpm tsx scripts/seed-demo.ts  # LIVE testnet demo flows + proof bundles (generates demo wallets into .env.local)
pnpm verify:proof            # re-check bundle hashes + Horizon tx existence
pnpm test                    # unit/integration (live Reflector test gated by RUN_LIVE_REFLECTOR=1)
pnpm test:e2e                # Playwright (needs `pnpm exec playwright install chromium` once)
pnpm build && pnpm lint && pnpm typecheck
docker compose up -d postgres && DATABASE_URL=postgres://settleguard:settleguard@localhost:55433/settleguard pnpm db:migrate
```

Env vars (names only in `.env.example`): `GAIAN_*`, `FYSTACK_*` (dropped leg), `TRUSTLESS_*`, `STELLAR_*`, `DEMO_FUNDER_SECRET`, `DEMO_ESCROW_SECRET`, `REFLECTOR_*`, `DATABASE_URL`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`, `DEMO_MODE`, `LOG_LEVEL`.

Spikes (each records real probe evidence): `pnpm spike:gaian | spike:escrow | spike:reflector | spike:fystack`.

## Demo

1. `pnpm tsx scripts/seed-demo.ts` (≈1 min: friendbot funding + 4 live txs + rate pin).
2. Open `/` — strips for SETTLED (release-path demo) and REFUNDED (expiry) intents.
3. Open each **verify bundle** — legs, tx links, fixture disclosures.
4. Press **Create guarded intent**, watch a new intent lock (HELD `GAIAN_NOT_CONFIGURED` without Gaian keys — by design, labeled).

## Verification — what is real, live, mocked

| Claim | Status |
|---|---|
| Escrow lock/release/refund txs | **Real + live on Stellar testnet** (Horizon-verifiable hashes in `proof/*.json`; `pnpm verify:proof` PASS) |
| Reflector rate pin | **Real + live** (Pulse mainnet-read, fresh at capture; labeled `mainnet-read`) |
| Gaian quote→order→verify→status | **Real code, BLOCKED_NO_KEYS** — sandbox gateway probed live (401/500 shape, `X-Request-ID` fix); no quote claimed. Intents show `quote: MISSING` honestly. |
| Trustless escrow deploy/fund/release | **Real code, BLOCKED_NO_KEYS** — beta API probed `401`; native-hold fallback used and labeled |
| Fystack custody | **DROPPED** (`docs/spikes/fystack.md`) — Git-side client retained, not claimed |
| Fiat payout (intent SETTLED leg) | **NOT EXECUTED without Gaian keys** — seeded SETTLED bundle means *escrow released* with `holdReason: ESCROW_RELEASED_FIAT_LEG_NOT_EXECUTED_GAIAN_NOT_CONFIGURED` + fixture labels. Never presented as paid fiat. |
| Fixtures (allowed, labeled in every bundle) | `sandbox-vietqr-prefill`, `demo-ttl-*`, `native-hold-xlm-demo-asset`, `escrow-release-path-demo`, `expiry-refund-forced-clock+60s` |
| Mocked money legs | **None.** Test doubles exist only in unit tests (injected fetch/payments) to verify logic deterministically. |

## Security and Reliability

See [`docs/security-review.md`](docs/security-review.md): raw-body webhook HMAC + replay window + dedupe, constant-time cron secret, testnet-only Horizon guard, fail-closed stale oracle, exactly-once refund, idempotent intents/webhooks, secret scan clean.

## Limitations and Roadmap

- Gaian/Trustless live settlement needs tenant sandbox keys (unblock instructions in `docs/spikes/`); then re-run seed to capture a true fiat SETTLED bundle and claim the sponsored pool.
- In-memory store is process-local; Postgres mirror is best-effort (see security review residuals). Make DB authoritative + unique terminal-tx constraint before multi-instance/mainnet.
- Mainnet: not attempted (testnet + sandbox by design). Next: Gaian keyed E2E (sign `encodedTransaction`, verify, poll to COMPLETED), Trustless USDC escrow with funded testnet USDC, public deploy + Passport repo linking.
