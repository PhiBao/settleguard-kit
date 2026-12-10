# CHECKLIST — Build Your Bridge rules + §23 artifacts (Gate 3)

Evidence key: PASS = verified this session · FAIL = not met · NEEDS-ME = founder action required.

| Item | Status | Evidence |
|---|---|---|
| Passport builder profile (every member, same GitHub as Rise In) | **NEEDS-ME** | Guide: https://risein.com/guide/stellar-passport-builder-profile — founder completes per member, keep Projects visibility ON |
| Repo public + linked on Passport | **NEEDS-ME** | Local repo ready (T01–T24 history); founder pushes to GitHub, links via Builder profile → Projects (one teammate enough) |
| Registered on Passport/Rise In for this hackathon | **NEEDS-ME** | Confirm registration confirmations for every member |
| Submission by Dec 20 (assumed 23:59 GMT-3) | **NEEDS-ME** | Confirm exact hour on live form; submit only after founder Gate-3 approval |
| Working demo (live deployment) | **FAIL→NEEDS-ME** | Local/prod server verified (create intent 201 in 9s, verify pages 200); public Vercel deploy pending founder account (`vercel.json` ready) |
| Clear README (what/how/which Stellar tools) | PASS | README.md T20 — sponsor file:line refs verified by grep |
| Real problem for real users | PASS | Lost quote state / expired-quote refunds; seeded live flows |
| Sponsored pool ≥1 real Fystack/Gaian integration | **FAIL (not claimed)** | Gaian client real + gateway probed, but no tenant keys → no real settlement executed. Correctly NOT claimed. Unblock: sandbox keys → rerun seed |
| Ecosystem bonus (2+ tools) | PASS (partial honesty) | Reflector LIVE + Stellar LIVE + Gaian/Trustless implemented key-gated; README table states each status plainly |
| Fresh-build / prior-work rule | NEEDS-ME | Not published on event page; conservative fresh build adopted. Confirm clause on form |
| Version-control expectations | PASS (assumed) | Continuous history T01… onward, public on push |
| AI disclosure | PASS | README Provenance names AI agent role + gates |
| Partner-prize limits / double-entry | NEEDS-ME | Not published; confirm before claiming sponsored pool |
| Video rules | NEEDS-ME | None found on event page; none recorded. If form mandates video → founder decides at Gate 3 |
| Judging format / Demo Day slot | NEEDS-ME | Dec 21–29 + Dec 30 known; slot length assumed 4-min live (rehearsed) |
| `.env.example` + no secrets in repo | PASS | Names only; `git log` scan clean (T17); `.env.local` gitignored |
| Proof links logged-out | PASS | Explorer tx 200 (stellar.expert); `/verify/*` + bundles in repo; local app logged-out by design (no auth) |
| README/diagrams/favicon | PASS | T20/T21/T22 (SVG+PNG diagrams, QR-lock favicon served 200) |
| Tests build/lint/typecheck | PASS | Re-run at T24; see CHECKLIST run log there |
| Proof bundles verify | PASS | `pnpm verify:proof` PASS (hash + Horizon-found lock/release/refund) |
| Sponsor write-ups | PASS (draft) | `build/submission/SUBMISSION.md` per-partner sections ready to paste |
| Judge Q&A | PASS | `build/submission/QA.md` |
| Logged-out access check (repo/app/docs/proof) | PARTIAL | Local + explorer checked; GitHub/Vercel URLs pending founder push/deploy — recheck before submit |
| Agent submits nothing | PASS | No submit/register/upload calls made; stops at Gate 3 |

## Known issues (also in README Verification)
1. Gaian fiat settlement + Trustless USDC escrow: implemented, key-gated (spike docs). Seeded SETTLED = escrow release only, labeled on-bundle.
2. In-memory store process-local; Postgres mirror best-effort. Fresh process ledger falls back to disk bundles (by design).
3. Public deploy + GitHub push + Passport linking pending founder (above).

## T24 final run log (2026-12-10)
- `pnpm build` PASS · `pnpm lint` PASS · `pnpm typecheck` PASS
- `pnpm test` PASS — 42 passed, 2 skipped (live Reflector gated; DB integration gated on DATABASE_URL)
- `pnpm test:e2e` PASS — 2 passed (home form; seeded SETTLED/REFUNDED verify pages render live tx links)
- `pnpm verify:proof` PASS — 2 bundles, hashes match, all claimed txs Horizon-found
- Secret scan over full git history: 0 matches (Stellar secret pattern + sk-/gaian_secret/PRIVATE KEY)
- Rehearsal (T23): create-intent 201 in ~9s with real lock tx; cron guard 401 without secret; explorer tx HTTP 200
- Extra commit note: `T17-fix` (f5f42e0) annotates a test double's return types — recorded here, not hidden.
