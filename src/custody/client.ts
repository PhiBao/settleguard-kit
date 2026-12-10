import crypto from "node:crypto";

/**
 * Fystack API client (HMAC mode), server-side only.
 * Headers: ACCESS-API-KEY, ACCESS-TIMESTAMP, ACCESS-SIGN where
 * SIGN = base64( hex( HMAC-SHA256(secret, `method=&path=&timestamp=&body=`) ) ).
 * Body must be serialized ONCE and reused byte-for-byte for signing + sending.
 * Source: https://docs.fystack.io/authentication.md , wallets.md
 */

export function computeFystackSignature(opts: {
  secret: string; method: string; path: string; timestamp: string; body?: string;
}): string {
  const canonical = `method=${opts.method.toUpperCase()}&path=${opts.path}&timestamp=${opts.timestamp}&body=${opts.body ?? ""}`;
  const hex = crypto.createHmac("sha256", opts.secret).update(canonical).digest("hex");
  return Buffer.from(hex, "utf8").toString("base64");
}

export class FystackNotConfiguredError extends Error {
  code = "FYSTACK_NOT_CONFIGURED";
  constructor() {
    super("Fystack credentials not configured (FYSTACK_API_KEY / FYSTACK_API_SECRET).");
  }
}

export class FystackClient {
  readonly baseUrl: string;
  private apiKey: string;
  private secret: string;
  private fetchFn: typeof fetch;

  constructor(opts?: { baseUrl?: string; apiKey?: string; secret?: string; fetchFn?: typeof fetch }) {
    this.baseUrl = (opts?.baseUrl ?? process.env.FYSTACK_BASE_URL ?? "https://api.fystack.io").replace(/\/$/, "");
    this.apiKey = opts?.apiKey ?? process.env.FYSTACK_API_KEY ?? "";
    this.secret = opts?.secret ?? process.env.FYSTACK_API_SECRET ?? "";
    this.fetchFn = opts?.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0 && this.secret.length > 0;
  }

  private async call<T>(method: string, path: string, payload?: Record<string, unknown>): Promise<{ status: number; json: T }> {
    if (!this.isConfigured()) throw new FystackNotConfiguredError();
    const body = payload ? JSON.stringify(payload) : "";
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const sign = computeFystackSignature({ secret: this.secret, method, path, timestamp, body });
    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: method.toUpperCase(),
      headers: {
        "ACCESS-API-KEY": this.apiKey,
        "ACCESS-TIMESTAMP": timestamp,
        "ACCESS-SIGN": sign,
        "Content-Type": "application/json",
      },
      body: body || undefined,
    });
    const json = (await res.json().catch(() => ({}))) as T;
    return { status: res.status, json };
  }

  /** POST /api/v1/wallets — create wallet (standard|mpc|hd_mpc). */
  createWallet(body: { name: string; wallet_type: "standard" | "mpc" | "hd_mpc"; wallet_purpose?: string }) {
    return this.call("POST", "/api/v1/wallets", body as unknown as Record<string, unknown>);
  }

  /** GET /api/v1/wallets (or workspace-scoped variant when workspaceId given). */
  listWallets(workspaceId?: string) {
    const path = workspaceId ? `/api/v1/workspaces/${workspaceId}/wallets` : "/api/v1/wallets";
    return this.call("GET", path);
  }
}
