# QA — Judge Q&A (updated after real Gaian + Trustless + Soroban integration)

**What is it, in one sentence, and who is it for?**
SettleGuard Kit turns a local QR/bank quote into escrow-locked, rate-pinned, provable settlement (or auto-refund) on Stellar. For: a solo Stellar dev adding merchant QR payouts who loses quote state between Gaian and a block explorer.

**What did you build, what did you reuse?**
Built (continuous history): Gaian signed client/gateway/settlement/bank + verified webhooks; Trustless v1+v2 clients and escrow service (lock/release/dispute-refund); Reflector guard with depeg/divergence holds; deterministic intent engine with DB-durable persistence (Neon), exactly-once expiry via Cloudflare cron; Soroban SettleGuard registry contract (deployed testnet, attests register/settle/refund); proof bundles with live re-verification; settlement-ledger UI; tests/e2e. Reused: Next.js/React, Stellar SDK, Zod/Drizzle/pg, Vitest/Playwright, Reflector Pulse, Trustless/Gaian APIs. AI agent assisted under founder gates (README Provenance). Extracted kit: `packages/gaian-kit`.

**How is each sponsor used, why necessary?**
Gaian settles fiat (real sandbox completion on the live app). Trustless holds USDC collateral through its contracts with approve/release and dispute refunds (v1 testnet contracts in the proof bundles). Reflector gates settlement on stablecoin depeg/movement vs $1. Stellar provides rails + our Soroban guard registry. Fystack spiked and deliberately dropped, not claimed. Remove any leg and a guarantee (payout, custody, price truth, attestation) disappears.

**What breaks first / biggest weakness?**
Honest: multi-instance expiry needs a claimed-at lease (two workers could race one refund — DB dedupe covers webhooks, not yet the expiry sweep); Trustless runs on v1/dev (beta v2 key family rejected our credential); guard contract is attestation-only (admin-gated, holds no funds); Gaian Direct Bank is production-only and unexercised on sandbox. All disclosed in README/security review.

**Why you?**
Money-path execution depth: HMAC gateways, exact-XDR signing, escrow lifecycles incl. dispute resolution, fail-closed oracles, and proof a judge can re-verify without trusting us. Builders-first distribution is the honest wedge; merchant adoption is next.

**What happens after the hackathon?**
Trustless mainnet + Gaian production corridor pilot (one merchant), DB lease hardening, kit publication, public-good listing.

**Is the seeded SETTLED bundle real?**
Yes: Gaian `completed`, Trustless contract `CA2JPDT3…` with lock/release txs, Soroban guard `Settled` — all re-checkable via `/verify/intent_930626b8-61e` (live re-check at render) and `pnpm verify:proof`. The REFUNDED bundle skips Gaian by disclosed demo flag and proves the dispute-refund path. No mocked money legs.
