# settleguard-gaian-kit

Signed Gaian v2 client + Stellar settlement orchestration, extracted from the SettleGuard reference app (`packages/gaian-kit` in https://github.com/PhiBao/settleguard-kit).

What you get in ~5 lines of your own code (vs hand-rolling HMAC signing, sandbox user/KYC provisioning, quote TTL management, XDR signing, verify branching, and status polling):

```ts
import { GaianClient, GaianSettlement } from "settleguard-gaian-kit";

const settlement = new GaianSettlement(new GaianClient()); // env: GAIAN_BASE_URL, GAIAN_API_KEY, GAIAN_API_SECRET
const userId = await settlement.ensureUser(payerPublicKey); // creates + KYCs sandbox user once
const quote = await settlement.createQuote(qrString, 250000 /* VND minor */, payerPublicKey, userId);
const order = await settlement.placeOrderForQuote(quote); // XLM path payment, sendMax + memo
// fund `order.sendMax` XLM into the signing account, then:
const done = await settlement.payExistingOrder(quote, order, payerSecretKey); // completed, chainTxHash
```

## Install (monorepo source today)

This package ships as TypeScript source (no build step) and runs in the reference app today. To consume it:

1. Copy/vendored-install `packages/gaian-kit` or depend on the git repo path.
2. Set server-side env: `GAIAN_BASE_URL=https://sandbox.gaian.network`, `GAIAN_API_KEY`, `GAIAN_API_SECRET` (never browser code).
3. Peer dep: `@stellar/stellar-sdk` ^17.
4. Call `ensureUser` once (persist the returned userId via the `onProvisioned` callback), then quote → order → fund pay account with `sendMax` → `payExistingOrder`.

## API

- `GaianClient` — signed v2 calls (parseQr, quote, orders, verify, status, users/wallets/KYC, banks/direct). Signing: HMAC-SHA256 over `apiKey+method+path+query+canonicalBody+timestamp`, base64url with padding kept; sends `X-Request-ID`.
- `GaianGateway` — typed receipts (`GaianQuoteReceipt`), verify branching on `data.status`, webhook signature verification (raw-body HMAC + replay window).
- `GaianSettlement` — sandbox-safe orchestration: refuses production base URLs and non-testnet Horizon. `payAndVerify` = place + pay in one call.
- `GaianBank` — Direct Bank Transfer (production-only): verify account (never hard-fails invalid) → direct quote.

## Safety

Sandbox/testnet only by construction. Quotes live 120s and are single-use. `verifyOrder` returns HTTP 200 even when pending/failed — branch on `data.status`, never on HTTP status alone.

See the reference app's `docs/spikes/gaian.md` for the full live evidence trail (including the undocumented `X-Request-ID` requirement and KYC nationality/market gates).
