# SettleGuard Kit

**The escrow-guarded QR/bank settlement kit that turns a Gaian quote into traceable fiat with money-back policy.**

**Live app:** https://settleguard-kit.vercel.app · **Repo:** https://github.com/PhiBao/settleguard-kit — judges need no keys or credentials.

**Try it in 60 seconds**

1. Open the live app → **Create guarded intent** (sandbox VietQR pre-filled). A real Gaian sandbox settlement runs (≈30–50s: quote → Trustless escrow lock → signed payout → `completed`) and the intent lands `SETTLED`.
2. Open `/verify/intent_930626b8-61e` — the seeded **real settlement**: Gaian quote/order/`completed`, Trustless USDC escrow contract, Soroban guard attestation, Reflector pins.
3. Open `/verify/intent_2dd31696-d65` — **expiry refund** via Trustless dispute resolution, guard record `Refunded`. Run `pnpm verify:proof` locally: it re-checks bundle hashes, Horizon txs, Gaian status, and on-chain guard state.

**Most important proof**

- [`proof/intent_930626b8-61e.json`](proof/intent_930626b8-61e.json) — SETTLED: Gaian quote `9aca62ea…`, order `57c7c562…`, `completed`, chain tx `1e1f9c4a…`; Trustless contract `CA2JPDT3…`, lock `11964fe6…3136`, release `4a8f9e53…0274a`; guard register `259d0c36…6127`, settle `d6e184f2…83a06`.
- [`proof/intent_2dd31696-d65.json`](proof/intent_2dd31696-d65.json) — REFUNDED: Trustless contract `CDXK6R46…`, lock `ee0f8ec2…d91`, dispute-resolve refund `74519447…bccac`; guard register `cb76c293…485c2f`, refund `2c2682c6…918b`.
- Soroban guard contract (testnet): `CAQUUNYWLL4C3I3F74LWKXUIITC35DMIKY652SDD2QI2MUFVYIVE3WQI` — `register/settle/refund/get` in `contracts/settle-guard/`.
- Spike evidence: [`docs/spikes/`](docs/spikes/) (Gaian live completed, Trustless v1 live, Reflector live, Fystack dropped).

---

## Product

- **What:** Settlement kit (SDK in `packages/gaian-kit`) + reference app. A Gaian QR/bank quote is pinned to a Reflector rate, collateral locks in a Trustless Work escrow, the payout settles on Stellar testnet, and every leg lands in one hash-verified proof bundle. Expiry refunds via Trustless dispute resolution.
- **Who:** A solo Stellar dev in Istanbul/Lima/Manila adding merchant QR payouts who today loses quote state between Gaian and a block explorer.
- **Problem:** Gaian v2 is quote-first/multi-step (120s quote TTL); devs hand-roll HMAC, lose quote IDs, and manually hunt txs. Expired quotes strand funds.
- **Value:** One guarded intent = locked collateral + countdown + automatic refund + one verification URL.
- **Why now:** Gaian sandbox, Trustless v1/v2, Reflector Pulse, and modern Stellar SDKs compose in days.

## User Experience

- **First action:** *Create guarded intent* (sandbox VietQR pre-filled, labeled fixture).
- **Activation:** Quote + escrow lock tx + rate pin appear; refund armed.
- **Workflow:** `QUOTED → LOCKED → VERIFYING → SETTLING → SETTLED | REFUNDED | HELD` (`src/intents/machine.ts`).
- **Differentiation:** escrow is the settlement state machine; settlement-ledger UI (strips + leg timeline + proof panel), not a dashboard.

## Innovation

Loss-proof settlement state with independently re-verifiable proof: signed Gaian settlement, Trustless escrow contracts, Reflector depeg/divergence gate, and a Soroban guard registry attesting lifecycle state — each leg removable only by breaking the guarantee.

## Hackathon Relevance

- **Main track:** Open / Builder Tools. Repo public + linked on Stellar Passport.
- **Sponsored Stellar Payments pool:** Gaian integration is real and in the critical path (completed sandbox settlement on the live app). Claiming it is the founder's final decision at submission.

### Sponsor integration map (exact files)

| Sponsor | Job | Code | Live status |
|---|---|---|---|
| **Gaian** | Settlement: user/KYC provisioning, quote (148/USDC), XLM order, exact-XDR signing, verify/poll; Direct Bank (production-only); HMAC webhooks | `packages/gaian-kit/src/settlement.ts`, `client.ts:17`, `gateway.ts` verify branching; app `src/gaian/*` shims | **LIVE** — `completed` in seeded + public live intents |
| **Trustless Work** | Escrow custody: deploy/fund/approve/release; dispute+resolve refund (v1 dev API; v2 client included) | `src/escrow/client.ts` (v1+v2), `src/escrow/service.ts` lock/release/refund | **LIVE (v1 testnet)** — contracts `CA2JPDT3…` (settled) + `CDXK6R46…` (refunded) |
| **Reflector** | Rate truth + load-bearing gate: depeg (>2%) and movement (>1%) between pins holds settlement | `src/reflector/guard.ts` `fetchRatePin`/`rateDivergence`, `client.ts` `lastprice` | **LIVE** (Pulse mainnet-read, labeled) |
| **Stellar/Soroban** | Rails + own guard contract attesting register/settle/refund | `contracts/settle-guard/` (`CAQUUNYW…3WQI`), `src/escrow/service.ts` guard invokes | **LIVE** — guard state read back in `verify:proof` |
| **Fystack** | — | `src/custody/client.ts` | **DROPPED** deliberately, not claimed (`docs/spikes/fystack.md`) |

Escrow semantics (disclosed): the payer locks USDC collateral in Trustless escrow; Gaian pays the beneficiary fiat; on completion the collateral is approved/released back to the payer. On failure/expiry the dispute resolver refunds the payer in full. Native-hold (XLM) remains the no-key fallback, labeled in bundles.

## Provenance

- **Built during the hackathon:** all repo code (continuous one-task-per-commit history T01–T24 + post-Gate-3 integration commits). New: clients/gateways, settlement orchestration, escrow service, state machine, DB persistence, proof system, UI, Soroban contract, Cloudflare cron Worker, tests.
- **Reused:** Next.js/React, Stellar SDK, Zod/Drizzle/pg, Vitest/Playwright; Trustless/Reflector/Gaian APIs and contracts; testnet/friendbot.
- **AI tools:** AI coding agent assisted research/spec/implementation under founder gates (disclosed). No AI model runs inside the product; money state is deterministic.

## Architecture

```
QR/bank → Reflector pin → Gaian quote+order → Trustless lock (USDC) → Gaian payout (escrow-signed or funder-signed by mode)
→ verify/poll completed → approve+release collateral (SETTLED) | expiry → dispute+resolve refund (REFUNDED)
→ Soroban guard register/settle/refund → ProofBundle + /verify/<id>
```

- Backend required (§9): secrets server-side, signed webhooks, orchestration, expiry worker, durable persistence.
- Runtime: TypeScript + Next.js 15.5.29 + Vercel; Neon Postgres authoritative (schema in `src/db/`); Cloudflare Worker cron every 5 min calls the protected Vercel expiry route.
- Key modules: `packages/gaian-kit`, `src/escrow`, `src/reflector`, `src/intents`, `src/proof`, `contracts/settle-guard`, `worker/`.

![Architecture](docs/architecture.png) ![State machine](docs/state-machine.png) ![Verification](docs/verification.png)

## Running

```bash
pnpm install
cp .env.example .env.local   # fill keys server-side; never commit .env.local
pnpm dev                     # http://localhost:3000
pnpm tsx scripts/seed-demo.ts  # LIVE Gaian + Trustless + guard flows; writes proof/*.json
pnpm verify:proof              # hashes + Horizon + Gaian status + guard state
pnpm test && pnpm test:e2e
pnpm build && pnpm lint && pnpm typecheck
stellar contract build --manifest-path contracts/settle-guard/Cargo.toml  # guard contract (optional)
npx wrangler deploy            # expiry cron worker
```

Env names only in `.env.example`. Spikes: `pnpm spike:gaian | spike:escrow | spike:reflector | spike:fystack`.

### Use the kit (Open / Builder Tools)

The Gaian orchestration ships as a consumable package — [`packages/gaian-kit`](packages/gaian-kit/README.md), released as **v0.1.0** on GitHub ([release](https://github.com/PhiBao/settleguard-kit/releases/tag/v0.1.0)):

```bash
npm install https://github.com/PhiBao/settleguard-kit/releases/download/v0.1.0/settleguard-gaian-kit-0.1.0.tgz
# or: npm install github:PhiBao/settleguard-kit#v0.1.0
```

Then set `GAIAN_BASE_URL=https://sandbox.gaian.network` + `GAIAN_API_KEY`/`GAIAN_API_SECRET` server-side and call `ensureUser → createQuote → placeOrderForQuote → payExistingOrder` (5-line quickstart in the kit README). TypeScript source package (transpile via Next/tsx/bundler) — MIT.

## Demo

Live app → **Create guarded intent** (real settlement, ~30–50s) → `/verify/intent_930626b8-61e` (SETTLED) → `/verify/intent_2dd31696-d65` (REFUNDED) → `pnpm verify:proof`. Script: `docs/demo-checklist.md`.

## Verification — real vs mocked

| Claim | Status |
|---|---|
| Gaian completed settlement | **Real + live** (sandbox; status re-fetched in verify) |
| Trustless escrow lifecycle | **Real + live** (v1 testnet contracts; lock/release/refund txs Horizon-found) |
| Soroban guard attestation | **Real + live** (`get()` state matches bundle in verify:proof + /verify live re-check) |
| Reflector pins + divergence gate | **Real + live** (fail-closed, unit-tested) |
| Fystack | **DROPPED**, not claimed |
| Mocked money legs | **None** (test doubles only in unit tests) |
| Fixtures (labeled) | `sandbox-vietqr-prefill`, `demo-ttl-*`, `native-hold-xlm-demo-asset` (fallback only), `escrow-release-path-demo`, `demo-skip-gaian-settlement-expiry-path`, `expiry-refund-forced-clock+60s` |

## Security and Reliability

See [`docs/security-review.md`](docs/security-review.md): raw-body webhook HMAC + replay window + DB dedupe, constant-time cron secret, testnet-only Horizon guard, fail-closed oracle, exactly-once refund, idempotent intents, secret scan clean.

## Limitations and Roadmap

- Trustless runs on v1 (dev/testnet); v2 (beta) client is implemented but the provisioned key is v1-scoped. Mainnet needs Trustless mainnet key + USDC float + Gaian production keys (real fiat — out of scope for the demo).
- Gaian Direct Bank is production-only (implemented, not exercised on sandbox).
- Guard contract is attestation-only (admin-gated registry, no custody); custody is Trustless/native-hold.
- Cloudflare cron's scheduled handler couldn't be triggered via local `wrangler dev` in this env (IPC error); deployed `*/5` schedule + protected endpoint (200) verified.
- Next: mainnet corridor pilot, DB-authoritative multi-instance hardening, public-good listing.
