# QA — Judge Q&A (AGENTS.md §23, updated after real Gaian integration)

**What is it, in one sentence, and who is it for?**
SettleGuard Kit turns a local QR/bank quote into escrow-locked, rate-pinned, provable settlement (or auto-refund) on Stellar. For: a solo Stellar dev adding merchant QR payouts who loses quote state between Gaian and a block explorer.

**What did you build, what did you reuse?**
Built (continuous commit history T01–T24 + real-integration commits): Gaian signed client/gateway, sandbox user+KYC+quote+order+paid-XDR+verify+poll orchestration, bank path, HMAC webhook receiver with replay window/dedupe; Trustless v2 client + escrow service; Reflector guard; intent state machine, exactly-once expiry refund; proof bundles + verify script; ledger UI; live seed; Cloudflare cron Worker; tests/e2e. Reused: Next.js/React, Stellar SDK, Zod/Drizzle, Vitest/Playwright, Reflector Pulse, Stellar testnet/friendbot. AI agent assisted research/spec/implementation under founder gates (disclosed in README Provenance).

**How is each sponsor used and why necessary?**
Gaian is the settlement last mile — a real sandbox quote→order→XLM path payment→verify→`completed` runs on the live app. Stellar settles/proves with testnet txs. Reflector pins the rate and fails closed when stale. Trustless Work is the intended escrow leg (client implemented; API key unavailable) — the app uses a labeled Stellar-native escrow hold with real txs. Fystack was spiked and deliberately dropped, not claimed.

**What breaks first at scale / biggest weakness?**
Honest: (1) in-memory store is process-local — multi-instance needs DB-authoritative intents + unique terminal-tx constraint; (2) Trustless API key absent means native-hold escrow instead of audited escrow contracts; (3) Gaian quotes are single-use with 120s TTL, so orchestration must stay within that window; (4) Cloudflare Worker cron's scheduled handler couldn't be locally triggered here (wrangler dev IPC error) — the protected Vercel endpoint returned 200 and the deployed `*/5` schedule is confirmed.

**Why you?**
Execution depth on Stellar money paths: signed HMAC gateways, oracle fail-closed, escrow lifecycle, proof a judge can independently re-check. Merchant distribution is not proven yet — builders-first is the honest wedge.

**What happens after the hackathon?**
Trustless beta key → audited escrow contracts; DB-authoritative persistence; one mainnet corridor pilot; public-good/Registry listing.

**Does the seeded SETTLED bundle really settle fiat?**
Yes now: Gaian sandbox status is `completed`, with quote/order IDs and a Stellar testnet chain tx in `proof/intent_fbde5851-3f7.json`, re-fetchable with `pnpm verify:proof`. The REFUNDED bundle intentionally skips Gaian (`demo-skip-gaian-settlement-expiry-path`, disclosed in the bundle) to prove the money-back path. No mocked money legs anywhere in the product.
