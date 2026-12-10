# SettleGuard Kit

**The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.**

**Live app:** https://settleguard-kit.vercel.app · **Repo:** https://github.com/PhiBao/settleguard-kit · Local: `pnpm dev` → `http://localhost:3000`. Judges need no keys or credentials.

**Try it in 60 seconds**

1. Open the live app and press **Create guarded intent** with the pre-filled sandbox VietQR — a real Gaian sandbox settlement runs end to end (~25–30s) and the intent reaches `SETTLED` with `completed` status.
2. Open `/verify/intent_fbde5851-3f7` — the seeded **real settlement** bundle: Gaian quote/order/`completed`, Stellar escrow lock, chain payout tx, escrow release, Reflector pin.
3. Open `/verify/intent_ff70608a-080` — the **refund** bundle: escrow locked, intent expired, real refund tx on Stellar testnet. Then run `pnpm verify:proof` locally to re-check hashes and all legs (Gaian status re-fetched with sandbox keys).

**Most important proof (open these first)**

- [`proof/intent_fbde5851-3f7.json`](proof/intent_fbde5851-3f7.json) — Gaian quote `3d305647-…`, order `44f45abf-…`, status `completed`, chain tx `8bfe7534…`, escrow lock `31efbdc6…`, release `73ff7c25…`.
- [`proof/intent_ff70608a-080.json`](proof/intent_ff70608a-080.json) — expiry refund tx `e5dfacb9…` (demo flag `demo-skip-gaian-settlement-expiry-path` disclosed).
- Reflector / Gaian / Trustless / Fystack spike evidence: [`docs/spikes/`](docs/spikes/). `pnpm verify:proof` → `{"result":"PASS"}` with Gaian status=10 and Horizon-found txs.

---

## Product

- **What:** A settlement kit/SDK + reference app that binds a Gaian QR/bank quote to a Stellar escrow lock, pins the quote to a Reflector rate, and leaves one judge-openable proof bundle. If the quote expires, escrow refunds automatically.
- **Who:** A solo Stellar dev in Istanbul/Lima/Manila adding merchant QR payouts who today loses quote state between Gaian and a block explorer.
- **Problem:** Gaian v2 is quote-first and multi-step (`parseQr → quote → order → verify → status`, quote TTL 120s). Devs hand-roll HMAC signing, lose quote IDs, and manually hunt txs. Expired quotes become support tickets.
- **Value:** One guarded intent = locked funds + countdown + automatic refund + one verification URL.
- **Why now:** Gaian v2 sandbox, Trustless Work v2 escrow API, Reflector Pulse feeds, Stellar testnet rails now compose in days.

## User Experience

- **First action:** Press *Create guarded intent* (sandbox VietQR pre-filled, labeled fixture).
- **Activation:** Quote leg + escrow lock tx + rate pin appear on the intent strip; refund is armed.
- **Workflow:** `QUOTED → LOCKED → VERIFYING → SETTLING → SETTLED | REFUNDED | HELD` (`src/intents/machine.ts`).
- **Differentiation:** Escrow is the settlement state machine, not an add-on. Settlement-ledger UI (strips + leg timeline + proof panel), not a dashboard.

## Innovation

Loss-proof settlement state: quote-bound escrow with a live fiat settlement and automatic expiry refund, independently verifiable through one bundle. The sandbox user + KYC + quote + XLM path-payment signing + Gaian completion are all real; no leg is simulated.

## Hackathon Relevance

- **Main track:** Open / Builder Tools (Build Your Bridge $1,100 pool). Public repo linked on Stellar Passport by the founder.
- **Sponsored pool:** Gaian is now integrated for real in the critical path (sandbox settlement completed). Claim decision is the founder's at submission — confirm double-entry on the live form.
- **Judging fit:** working public demo, judge-first README, real problem, proof a judge can open logged-out.

### Sponsor integration map (exact files)

| Sponsor | Job in product | Code (file:line) | Live status |
|---|---|---|---|
| **Gaian** | Settlement leg: Parse-QR → Quote → Order → sign XDR → Verify → Status; Direct Bank quote/verify; HMAC webhooks | `src/gaian/client.ts:17` `signGaianRequest`, `:53` `GaianClient`; `src/gaian/gateway.ts:48` parseQr, `:54` createQuote, `:60` placeOrder, `:66` verifyOrder; `src/gaian/settlement.ts` (user/KYC/quote/pay/verify/poll); `src/gaian/bank.ts`; webhook `src/gaian/gateway.ts:86`, `app/api/gaian/webhook/route.ts:31` | **LIVE**: sandbox quote → order → Stellar testnet XLM payment → Gaian verify → `status 10 completed`; seed bundle + live public create both SETTLED. |
| **Trustless Work** | Trust leg: escrow deploy/fund/release (v2 build→sign→submit) | `src/escrow/client.ts:36` `signXdrExactly`, `:70` deployEscrow, `:80` fundEscrow, `:85` releaseFunds, `:90` sendTransaction; `src/escrow/service.ts` lock/release | **Implemented; API key unavailable** (`docs/spikes/escrow.md`, beta probe `401 AUTH_INVALID_FORMAT`). Labeled Stellar-native escrow hold fallback used for real txs. |
| **Reflector** | Rate truth: Pulse `lastprice` pin + staleness gate | `src/reflector/client.ts:89` `readLastPriceByScVal`, `:30` `stalenessVerdict`; `src/reflector/guard.ts:17` `fetchRatePin` | **LIVE** (Pulse mainnet-read; labeled `mainnet-read` in bundles). |
| **Stellar / Soroban** | Settlement rails: real testnet payments, memos, Horizon proof | `src/escrow/service.ts` EscrowService/lock/release/refund; `src/gaian/settlement.ts` XDR signing | **LIVE** — lock/release/refund + Gaian chain payout txs in `proof/*.json`. |
| **Fystack** | Custody (conditional) | `src/custody/client.ts` `computeFystackSignature` | **DROPPED** (`docs/spikes/fystack.md`) — not claimed. |

**Native-hold fallback (disclosed):** Trustless API key was unavailable, so escrow uses a Stellar-native hold (payer → dedicated escrow account → payee/payer, memo-bound, real txs), labeled `native-hold` in every bundle. It never impersonates Trustless Work.

## Provenance

- **Built during the hackathon:** all repo code with continuous one-task-per-commit history T01–T24 plus post-Gate-3 real-integration commits. New: Gaian client/gateway/settlement/bank, Trustless client + escrow service, Reflector guard, intent engine, expiry worker, proof bundles, ledger UI, seed/verify scripts, Cloudflare cron Worker, tests.
- **Reused:** Next.js/React, Stellar SDK, Zod/Drizzle/pg, Vitest/Playwright; Trustless contracts/API (key-gated), Reflector Pulse, Stellar testnet + friendbot.
- **AI tools:** AI coding agent assisted research, spec/build package, implementation under founder gates (Gate 1 direction, Gate 2 build approval, Gate 3 edits). No AI model runs inside the product; money state is deterministic.

## Architecture

```
QR/bank input → Quote (Gaian) + RatePin (Reflector) → Escrow lock (Stellar) → Gaian order + signed XLM payment
→ Gaian verify + status completed → escrow release (SETTLED) | TTL expiry → refund (REFUNDED) → ProofBundle
```

- Backend required (AGENTS.md §9): HMAC/API secrets server-side, signed webhooks, quote orchestration, expiry worker, proof persistence.
- Runtime: TypeScript + Next.js 15.5.29 + Vercel; Postgres mirror (Neon-ready; in-memory + disk bundles locally). Rust/Soroban policy glue only if Trustless SDK proves insufficient (not needed).
- Expiry: Cloudflare Worker cron (`wrangler.jsonc`, every 5 min) calls the protected `/api/cron/expire` on Vercel; Vercel Hobby cannot run >daily cron.
- Key modules: `src/gaian/*`, `src/escrow/*`, `src/reflector/*`, `src/intents/*`, `src/proof/*`, `worker/index.ts`.

![Architecture — where money can get lost](docs/architecture.png)
![State machine — guards and expiry refund](docs/state-machine.png)
![Verification — bundle, checks, /verify page](docs/verification.png)

## Running

Prereqs: Node 22+, pnpm 10+ (11 works), optional Docker for Postgres.

```bash
pnpm install
cp .env.example .env.local   # fill keys server-side; never commit .env.local
pnpm dev
pnpm tsx scripts/seed-demo.ts  # LIVE Gaian sandbox + Stellar testnet flows, writes proof/*.json
pnpm verify:proof              # re-checks hashes, Horizon txs, and Gaian order status
pnpm test && pnpm test:e2e
pnpm build && pnpm lint && pnpm typecheck
npx wrangler deploy            # cron worker (secrets: APP_URL, CRON_SECRET)
```

Env names in `.env.example` only (no values): `GAIAN_*`, `TRUSTLESS_*`, `STELLAR_*`, `DEMO_FUNDER_SECRET`, `DEMO_ESCROW_SECRET`, `REFLECTOR_*`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`, etc.

## Demo

1. Live app → **Create guarded intent** (real Gaian settlement; ~27s).
2. Open `/verify/intent_fbde5851-3f7` (SETTLED, Gaian `completed`) and `/verify/intent_ff70608a-080` (REFUNDED).
3. `pnpm verify:proof` printout re-checks all legs.
4. 4-minute script: `docs/demo-checklist.md`.

## Verification — real vs mocked

| Claim | Status |
|---|---|
| Gaian quote→order→verify→status | **Real + live**: sandbox quote/order, signed XLM path payment on Stellar testnet, verify `completed`, IDs in proof bundle and `verify:proof` re-fetches status=10 |
| Escrow lock/release/refund txs | **Real + live** on Stellar testnet, Horizon-found |
| Reflector rate pin | **Real + live** (mainnet-read; staleness gate fail-closed) |
| Trustless escrow deploy/fund/release | **Real code, key-gated**; labeled native-hold fallback used for the escrow leg |
| Fystack custody | **DROPPED**, not claimed |
| Mocked money legs | **None.** Test doubles only in deterministic unit tests. |
| Fixtures (labeled) | `sandbox-vietqr-prefill`, `demo-ttl-*`, `native-hold-xlm-demo-asset`, `escrow-release-path-demo`, `demo-skip-gaian-settlement-expiry-path`, `expiry-refund-forced-clock+60s` |

## Security and Reliability

See [`docs/security-review.md`](docs/security-review.md): raw-body webhook HMAC + replay window + dedupe, constant-time cron secret, testnet-only Horizon guard, fail-closed stale oracle, exactly-once refund, idempotent intents/webhooks, secret scan clean.

## Limitations and Roadmap

- Trustless API key still needed for the escrow leg to use its audited contracts instead of the labeled native-hold; Fystack remains intentionally out.
- In-memory store process-local; Postgres mirror best-effort. Make DB authoritative + unique terminal-tx constraint before multi-instance/mainnet.
- Gaian direct bank path is production-only and is implemented but not exercised (sandbox cannot cover it).
- Cloudflare Worker cron's scheduled handler was verified via the protected Vercel endpoint (200) and the deployed `*/5` schedule; local `wrangler dev --test-scheduled` failed with an environment IPC error.
- Next: mainnet corridor pilot, grant/public-good listing, multi-instance persistence.
