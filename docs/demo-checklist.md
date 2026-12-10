# Demo Checklist — 4-minute live slot (rehearsed 2026-12-10)

Judging format unconfirmed (Demo Day Dec 30). Script sized for 4 min live + async verification.

| Time | Beat | Action | Evidence (rehearsal 2026-12-10) |
|---|---|---|---|
| 0:00–0:10 | Identity | "SettleGuard turns a local QR into traceable fiat with money-back escrow." Show ledger home. | Home title + sentence render (`/` 200) |
| 0:10–1:00 | Create | Press *Create guarded intent* (VietQR pre-filled). Watch rate pin + lock. | API create 9.0s → `HELD GAIAN_NOT_CONFIGURED`, lockTx `0889a001…` (real testnet) |
| 1:00–1:40 | Surprise | Open seeded REFUNDED bundle: "expired quotes refund themselves." Show refund tx. | `/verify/intent_e95e5042-c93` REFUNDED, refund tx linked |
| 1:40–2:40 | Settle path | Open SETTLED bundle; state disclosure honestly: escrow released, fiat leg not executed without Gaian keys. | `/verify/intent_d48fe020-7f1` SETTLED + holdReason + fixtures on-page |
| 2:40–3:30 | Proof | Run `pnpm verify:proof` (Horizon-found) + click explorer links logged-out. | PASS; stellar.expert tx → 200 |
| 3:30–4:00 | Payoff | "Every Stellar payments app rebuilds this. We ship the kit." README 60-second path. | README above-the-fold |

## Reliable path

- Gaian sandbox down/no keys → intents HELD with reason; seeded bundles carry the demo. Never claims settlement.
- Testnet congestion → create takes ~9s here; pre-seeded bundles are the fallback proof.
- Reflector stale → intent HELD `STALE_RATE` before lock (fail-closed, demo-able by pausing RPC).
- Wallet popups → none for judges (server-side signing; demo funder pre-funded in `.env.local` / Vercel env).
- Wifi → verification page also works from committed `proof/*.json` + explorer links.

## Not in demo

- No video recorded (founder decision at Gate 3 if event requires one).
- No mainnet, no real money, no judge keys/credentials required.
