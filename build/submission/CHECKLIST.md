# CHECKLIST — Build Your Bridge rules + §23 artifacts (post-Gate-3 real integration)

PASS / FAIL / NEEDS-ME with evidence.

| Item | Status | Evidence |
|---|---|---|
| Passport builder profile (every member, same GitHub as Rise In) | NEEDS-ME per member (founder confirmed own link) | https://risein.com/guide/stellar-passport-builder-profile |
| Repo public + linked on Passport | PASS | https://github.com/PhiBao/settleguard-kit (founder confirmed linked, Projects ON) |
| Registered for hackathon | NEEDS-ME per member | confirm Rise In/Passport registrations |
| Submission by Dec 20 (assumed 23:59 GMT-3) | NEEDS-ME | exact hour on live form |
| Live deployment works without local setup | PASS | https://settleguard-kit.vercel.app — `/`, health, both `/verify/*`, favicon all 200 logged-out; live create → SETTLED Gaian `completed` in ~27s |
| Working demo | PASS | `docs/demo-checklist.md`, live real settlement + refund bundle |
| README per §12 | PASS | README.md with identity + live URL + 60s try + proof above fold; sponsor map with file refs; provenance; verification table |
| Real problem for real users | PASS | lost quote state / expired-quote refunds; live flows |
| Sponsored pool ≥1 real Fystack/Gaian in critical path | PASS technically (Gaian real) / NEEDS-ME claim decision | Gaian sandbox settlement completed in public app + proof bundle; confirm double-entry before claiming |
| Ecosystem bonus (2+ tools) | PASS | Gaian + Stellar + Reflector live; Trustless key-gated labeled; Fystack dropped |
| Fresh-build / prior-work rule | NEEDS-ME confirm clause | not published; conservative fresh build, continuous history |
| Version control | PASS | public repo, T01–T24 + post-gate commits, one task per commit |
| AI disclosure | PASS | README Provenance names AI agent + gates |
| Partner-prize limits | NEEDS-ME | not published; confirm live form |
| Video rules | NEEDS-ME | none on event page; none recorded; founder decides if mandated |
| Judging format / slot | NEEDS-ME | Dec 21–29 + Dec 30; 4-min live assumed/rehearsed |
| `.env.example` + no secrets in git | PASS | names only; full-history secret scan 0 matches after final commit (recheck below) |
| Proof links logged-out | PASS | `/verify/*` on public URL; explorer tx links; proof JSON in public repo; Gaian IDs in bundle |
| Gaian settlement proof | PASS | `proof/intent_fbde5851-3f7.json` quote/order/status=completed/chainTx; `pnpm verify:proof` re-fetches Gaian status 10 |
| Expiry refund proof | PASS | `proof/intent_ff70608a-080.json` refund tx Horizon-found |
| Reflector proof | PASS | feed ID/value/timestamp/verdict in both bundles, live spike doc |
| README/diagrams/favicon | PASS | T20/T21/T22; diagrams embedded, favicon served 200 |
| Tests/build/lint/typecheck | PASS | final run log below |
| Sponsor write-ups | PASS draft | `build/submission/SUBMISSION.md` |
| Judge Q&A | PASS | `build/submission/QA.md` |
| Cron (expiry) | PASS with caveat | CF Worker `settleguard-expiry` deployed, `*/5` schedule; protected Vercel endpoint 200; local wrangler dev test blocked by env IPC error |
| Never submitted | PASS | no event-platform writes; no submission tools called |

## Known issues (README discloses)
1. Trustless API key absent → labeled native-hold escrow instead of Trustless contracts; Fystack dropped.
2. In-memory store process-local; Postgres mirror best-effort.
3. Gaian Direct Bank is production-only (implemented, not exercised).
4. CF Worker scheduled handler not locally triggerable here; endpoint + deployment verified.

## Final run log (post-Gate-3, 2026-12-10)
- `pnpm build / lint / typecheck` PASS (Next patched to 15.5.29 for Vercel vulnerability gate)
- `pnpm test` 42 passed, `pnpm test:e2e` 2 passed
- `pnpm verify:proof` PASS — both bundles, Gaian status=10, Horizon-found txs
- Live public create-intent → `SETTLED`, Gaian `completed` (~27s)
- `vercel deploy --prod` → https://settleguard-kit.vercel.app; `wrangler deploy` → settleguard-expiry `*/5`
- Secret scan: re-run at final commit; gitignored `.env.local`/`.dev.vars` never committed
