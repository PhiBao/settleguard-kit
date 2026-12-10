# T06 Spike — Fystack custody (2026-12-10) — DECISION: DROP

**Result: BLOCKED_NO_KEYS → DROP (per DECISIONS D08).**

Evidence (real HTTP):
- Correctly signed dummy `POST /api/v1/wallets` → `400 {"success":false,"message":"... 'AccessAPIKey' failed on the 'uuid4' tag","code":2408}`.
  The gateway validated headers/signature shape and rejected the key format — endpoint live, signing correct.
- No sandbox workspace/credentials exist in this environment; creating one requires a Fystack account (founder step).

Implemented for real in `src/custody/client.ts`: `ACCESS-SIGN = base64(hex(HMAC-SHA256(secret, "method=..&path=..&timestamp=..&body=..")))`, body serialized once. Verified deterministically in `tests/integration/fystack.spike.test.ts`.
Sources: https://docs.fystack.io/authentication.md · https://docs.fystack.io/wallets.md

**DROP rationale:** MVP settlement does not need MPC custody to prove the thesis (escrow hold + Gaian settlement + Reflector pin). Custody = Stellar testnet demo funder wallet (server-side secret, gitignored). Fystack is **not** claimed in the product or sponsor map. If sandbox credentials are provided later, re-run `pnpm spike:fystack`; KEEP only with wallet + policy receipts.

README impact: sponsor table lists Fystack as DROPPED with this reason (T20).
