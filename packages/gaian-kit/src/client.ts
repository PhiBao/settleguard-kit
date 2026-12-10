import crypto from "node:crypto";

/**
 * Gaian API v2 client (server-side only).
 * Auth: HMAC-SHA256 over `apiKey + method + path + query + canonicalBody + timestamp`,
 * base64 with +/ -> -_ and padding KEPT. See
 * https://developer.gaian.network/v2/authentication
 */

export function canonicalBody(payload: Record<string, unknown> | null | undefined): string {
  if (!payload) return "";
  const sorted: Record<string, unknown> = {};
  for (const k of Object.keys(payload).sort()) sorted[k] = payload[k];
  return JSON.stringify(sorted);
}

export function signGaianRequest(opts: {
  apiKey: string;
  secret: string;
  method: string;
  path: string;
  query?: string;
  body?: string;
  timestamp?: string;
}): { timestamp: string; signature: string } {
  const timestamp = opts.timestamp ?? Math.floor(Date.now() / 1000).toString();
  const message =
    opts.apiKey + opts.method.toUpperCase() + opts.path + (opts.query ?? "") + (opts.body ?? "") + timestamp;
  const signature = crypto
    .createHmac("sha256", opts.secret)
    .update(message)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_"); // keep "=" padding (do NOT use digest("base64url"))
  return { timestamp, signature };
}

export interface GaianResponse<T = unknown> {
  success: boolean;
  requestId?: string;
  data?: T;
  error?: { code?: string; message?: string; details?: unknown };
  httpStatus: number;
}

export class GaianNotConfiguredError extends Error {
  code = "GAIAN_NOT_CONFIGURED";
  constructor() {
    super("Gaian sandbox keys not configured (GAIAN_API_KEY / GAIAN_HMAC_SECRET). Set them server-side; never ship in browser code.");
  }
}

export class GaianClient {
  readonly baseUrl: string;
  private apiKey: string;
  private secret: string;
  private fetchFn: typeof fetch;

  constructor(opts?: { baseUrl?: string; apiKey?: string; secret?: string; fetchFn?: typeof fetch }) {
    this.baseUrl = (opts?.baseUrl ?? process.env.GAIAN_BASE_URL ?? "https://sandbox.gaian.network").replace(/\/$/, "");
    this.apiKey = opts?.apiKey ?? process.env.GAIAN_API_KEY ?? "";
    this.secret = opts?.secret ?? process.env.GAIAN_HMAC_SECRET ?? process.env.GAIAN_API_SECRET ?? "";
    this.fetchFn = opts?.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0 && this.secret.length > 0;
  }

  private async call<T>(
    method: string,
    path: string,
    payload?: Record<string, unknown>,
    query = "",
  ): Promise<GaianResponse<T>> {
    if (!this.isConfigured()) throw new GaianNotConfiguredError();
    const body = payload ? canonicalBody(payload) : "";
    const { timestamp, signature } = signGaianRequest({
      apiKey: this.apiKey, secret: this.secret, method, path, query, body,
    });
    const url = `${this.baseUrl}${path}${query ? `?${query}` : ""}`;
    const res = await this.fetchFn(url, {
      method: method.toUpperCase(),
      headers: {
        "Content-Type": "application/json",
        "X-Gaian-Key": this.apiKey,
        "X-Gaian-Signature": signature,
        "X-Gaian-Timestamp": timestamp,
        // Gateway rejects requests without it (found by T03 probe, 2026-12-10).
        "X-Request-ID": crypto.randomUUID(),
      },
      body: body || undefined,
    });
    const json = (await res.json().catch(() => ({}))) as GaianResponse<T>;
    return { ...json, httpStatus: res.status };
  }

  /** POST /api/v2/parseQr — decode a payment QR. Identity optional for VN/PH. */
  parseQr(body: { qrString: string; country?: string; userId?: string; email?: string; walletAddress?: string; network?: string }) {
    return this.call("POST", "/api/v2/parseQr", body as unknown as Record<string, unknown>);
  }

  /** POST /api/v2/quote — single-use quote, valid 120s. Stellar: chainId 148, USDC, fromAddress=G... */
  createQuote(body: {
    qrString: string; amount: number; chainId: number; settlementCurrency: string;
    userId?: string; email?: string; walletAddress?: string; fromAddress?: string; country?: string;
  }) {
    return this.call("POST", "/api/v2/quote", body as unknown as Record<string, unknown>);
  }

  /** POST /api/v2/orders — place order from quoteId. Stellar returns base64 XDR + memo. */
  placeOrder(body: { quoteId: string; sourceAsset?: "USDC" | "XLM" }) {
    return this.call("POST", "/api/v2/orders", body as unknown as Record<string, unknown>);
  }

  /** POST /api/v2/orders/{id}/verify — submit on-chain transactionHash. */
  verifyOrder(orderId: string, transactionHash: string) {
    return this.call("POST", `/api/v2/orders/${encodeURIComponent(orderId)}/verify`, { transactionHash });
  }

  /** GET /api/v2/orders/{id} — poll until terminal (10 completed, 20 failed, 21 cancelled, 22 expired). */
  getOrderStatus(orderId: string) {
    return this.call("GET", `/api/v2/orders/${encodeURIComponent(orderId)}`);
  }

  /** GET /api/v2/banks — list supported banks (production only). */
  listBanks() {
    return this.call("GET", "/api/v2/banks");
  }

  /** POST /api/v2/accounts/verify — never hard-fails invalid accounts (valid:false). Production only. */
  verifyBankAccount(body: { accountNumber: string; code: string; country: string }) {
    return this.call("POST", "/api/v2/accounts/verify", body as unknown as Record<string, unknown>);
  }

  /** POST /api/v2/quote/direct — direct bank quote (production only), consumed by POST /api/v2/orders. */
  createDirectQuote(body: {
    accountNumber: string; code: string; amount: number; country: string; chainId: number;
    settlementCurrency: string; walletAddress?: string; userId?: string; email?: string;
    beneficiaryName?: string; fromAddress?: string;
  }) {
    return this.call("POST", "/api/v2/quote/direct", body as unknown as Record<string, unknown>);
  }

  /** POST /api/v2/users — service-generated userId (no body). */
  createUser() {
    return this.call("POST", "/api/v2/users");
  }

  /** POST /api/v2/users/{id}/wallets — link an on-chain address to the user. */
  createUserWallet(userId: string, address: string, chain = "stellar") {
    return this.call("POST", `/api/v2/users/${encodeURIComponent(userId)}/wallets`, { address, chain });
  }

  /** POST /api/v2/users/{id}/kyc — submit sandbox KYC (synthetic demo identity only). */
  submitKyc(userId: string, body: Record<string, unknown>) {
    return this.call("POST", `/api/v2/users/${encodeURIComponent(userId)}/kyc`, body);
  }

  /** GET /api/v2/users/{id}/markets — check VN market access before quoting. */
  getUserMarkets(userId: string) {
    return this.call("GET", `/api/v2/users/${encodeURIComponent(userId)}/markets`);
  }
}

export const VIETQR_SANDBOX =
  "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B";
