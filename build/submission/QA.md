# QA — Judge Q&A (AGENTS.md §23, updated to what was built)

**What is it, in one sentence, and who is it for?**
SettleGuard Kit turns a local QR/bank quote into escrow-locked, rate-pinned, provable settlement (or auto-refund) on Stellar. For: a solo Stellar dev adding merchant QR payouts who today loses quote state between Gaian and a block explorer.

**What did you build during the hackathon, and what did you reuse?**
Built (this repo, T01–T24 commit history): Gaian signed gateway + bank path + verified webhooks, Trustless v2 client + escrow service, Reflector guard, intent state machine + expiry worker, proof bundles + verify script, ledger UI, tests/e2e, seed script with live testnet flows. Reused: Next.js/React, Stellar SDK, Trustless/Reflector contracts & feeds, Gaian APIs, friendbot/Horizon testnet. AI agent assisted research/spec/implementation under founder gates (disclosed in README Provenance).

**How does each sponsor get used, and why is that integration necessary?**
Gaian settles (QR/bank→fiat; without it no payout), Trustless holds/refunds escrow (without it expired quotes strand funds), Reflector prices (without it quotes are hardcodeable lies), Stellar settles/proves. Fystack was spiked and deliberately dropped (no sandbox creds; not claimed). Gaian/Trustless are implemented-for-real but key-gated in our env — intents HELD-labeled, spike docs show live gateway probes. We claim only Open/Builder Tools, not the sponsored pool, until a real Gaian settlement runs.

**What breaks first at scale / biggest weakness?**
Honest answer: (1) process-local in-memory store — multi-instance needs DB-authoritative intents + unique terminal-tx constraint; (2) Gaian 120s quote TTL vs chain latency needs disciplined re-quote; (3) native-hold fallback is custody-by-demo-key, not audited escrow — Trustless path exists for keyed deploys. Named in `docs/security-review.md` residuals.

**Why you?**
Execution depth on Stellar money paths (signed gateways, escrow lifecycle, oracle fail-closed, proof bundles a judge can re-verify) with honest labeling over demo gloss. No merchant distribution yet — builders-first is the credible path, with seeded merchant flows in the reference app.

**What happens after the hackathon?**
Unblock Gaian sandbox + Trustless beta keys → capture true fiat SETTLED bundle → claim sponsored pool legitimately; harden persistence (DB-authoritative), mainnet pilot with one corridor merchant, Registry/Scaffold listing as maintained public good.

**Seeded SETTLED bundle says holdReason ESCROW_RELEASED_FIAT_LEG_NOT_EXECUTED — is that settled?**
No — and it says so on the bundle. That intent executed the escrow release path on testnet (real tx) with fixtures disclosed; the Gaian fiat leg was not executed (no tenant keys). The REFUNDED bundle's expiry refund IS the full money-back flow, live. We would rather show you a labeled partial than a fake complete.
