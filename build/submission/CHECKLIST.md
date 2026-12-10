# CHECKLIST — Build Your Bridge rules + §23 artifacts (final, post-improvement)

PASS / FAIL / NEEDS-ME with evidence.

| Item | Status | Evidence |
|---|---|---|
| Passport builder profiles (every member) | NEEDS-ME per member | Founder's own link confirmed; guide: risein.com/guide/stellar-passport-builder-profile |
| Repo public + linked on Passport | PASS | https://github.com/PhiBao/settleguard-kit, founder-confirmed link, Projects ON |
| Registered for hackathon | NEEDS-ME per member | confirm on Passport |
| Submission by Dec 20 | NEEDS-ME | exact hour on form (assumed 23:59 GMT-3); founder submits |
| Live deployment without local setup | PASS | https://settleguard-kit.vercel.app — all routes 200 logged-out; live create SETTLED (Gaian completed + Trustless + guard) in ~48s |
| Durable intents | PASS | Neon Postgres authoritative; cold-start replay verified (check-store two-process test + public verify of API-created intent) |
| README per §12 | PASS | identity + live URL + 60s try + proof above fold; sponsor map; provenance; verification table |
| Real problem / real users | PASS | lost quote state, expired-quote refunds; live flows |
| Sponsored pool reality (Gaian) | PASS (claim decision founder's) | sandbox settlement completed in seeded + public intents; confirm double-entry |
| Trustless escrow reality | PASS (v1) | contracts CA2JPDT3…/CDXK6R46…, lock/release/refund txs Horizon-found |
| Reflector reality | PASS | pins in bundles; divergence gate unit-tested + live pass |
| Soroban own contract | PASS | CAQUUNYW…3WQI deployed; register/settle/refund invoked in flows; get() state verified |
| Fystack | DROPPED (disclosed) | docs/spikes/fystack.md; not claimed |
| Fresh-build / prior work | PASS (adopted) | continuous history from Dec 10 (in-window); confirm clause on form |
| Version control | PASS | public repo, one-task commits T01–T24 + integration commits |
| AI disclosure | PASS | README Provenance |
| Partner limits / double-entry | NEEDS-ME | confirm on form |
| Video rules | NEEDS-ME | none found; none recorded; founder decides if mandated |
| Judging format / slot | NEEDS-ME | Dec 21–29 + Dec 30 known; 4-min live script rehearsed (docs/demo-checklist.md) |
| Secrets hygiene | PASS | .env.example names only; full-history scan 0 matches; .env.local/.dev.vars gitignored |
| Proof logged-out | PASS | public /verify pages with live re-check; explorer links; proof JSON in repo |
| Favicon/identity/diagrams | PASS | QR-lock favicon 200; 3 designed diagrams embedded |
| Cron expiry | PASS with caveat | CF Worker */5 deployed + protected endpoint 200; local wrangler dev trigger blocked by env IPC error |
| Tests | PASS | 50 passed unit/integration + 2 e2e; build/lint/typecheck green |
| verify:proof | PASS | both bundles: hashes, Horizon, Gaian status 10, guard states Settled/Refunded |
| Nothing submitted by agent | PASS | no event-platform writes; founder submits after review |

## Known issues (README discloses)
1. Trustless on v1/dev (beta v2 key family rejected); mainnet needs separate keys + float.
2. Gaian Direct Bank production-only (implemented, unexercised).
3. Guard contract attestation-only; multi-instance expiry lease is future hardening.
4. Public create takes ~30–50s (real multi-tx flow) — demo script accounts for it.

## Final run log (2026-12-10)
- build/lint/typecheck PASS · tests 50 passed + e2e 2 passed · verify:proof PASS (2 bundles, all legs)
- Live public create: SETTLED, Trustless contract + guard hashes + Gaian completed (47.8s)
- Deploys: Vercel prod https://settleguard-kit.vercel.app · CF Worker settleguard-expiry */5 · GitHub main pushed
- Secret scan over full history: 0 matches
