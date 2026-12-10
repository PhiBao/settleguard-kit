import { Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";

/**
 * Trustless Work Core API v2 client (beta, Stellar Testnet).
 * Every mutating endpoint returns unsigned XDR; the CALLER signs locally and
 * submits via POST /stellar/send-transaction. The API never holds keys.
 * Source: https://docs.trustlesswork.com/trustless-work/v2-en/api-rest/introduction
 * Base: https://beta.api.trustlesswork.com  Auth: `x-api-key` header.
 */

export interface UnsignedTxResponse {
  unsignedXdr: string;
  txHash: string;
  contractId?: string | null;
}

export interface EscrowRoles {
  approvers: string[];
  serviceProviders: string[];
  platform: string;
  releaseSigners: string[];
  disputeResolvers: string[];
  receiver: string;
  admin: string;
  observers?: string[];
}

export class TrustlessNotConfiguredError extends Error {
  code = "TRUSTLESS_NOT_CONFIGURED";
  constructor() {
    super("Trustless Work API key not configured (TRUSTLESS_API_KEY).");
  }
}

/** Sign returned XDR exactly as returned (never re-prepare). */
export function signXdrExactly(unsignedXdr: string, secretKey: string, passphrase: string): string {
  const kp = Keypair.fromSecret(secretKey);
  const tx = TransactionBuilder.fromXDR(unsignedXdr, passphrase) as Transaction;
  tx.sign(kp);
  return tx.toXDR();
}

export class TrustlessClient {
  readonly baseUrl: string;
  private apiKey: string;
  private fetchFn: typeof fetch;

  constructor(opts?: { baseUrl?: string; apiKey?: string; fetchFn?: typeof fetch }) {
    this.baseUrl = (opts?.baseUrl ?? process.env.TRUSTLESS_BASE_URL ?? "https://beta.api.trustlesswork.com").replace(/\/$/, "");
    this.apiKey = opts?.apiKey ?? process.env.TRUSTLESS_API_KEY ?? "";
    this.fetchFn = opts?.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<{ status: number; json: T }> {
    if (!this.isConfigured()) throw new TrustlessNotConfiguredError();
    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: method.toUpperCase(),
      headers: { "x-api-key": this.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as T;
    return { status: res.status, json };
  }

  /** POST /escrow/single-release/v2/deploy → unsigned deploy tx + future contractId. */
  deployEscrow(body: {
    signer: string; engagementId: string; title: string; description: string;
    roles: EscrowRoles; amount: number; platformFee: number;
    milestones?: { description: string; status: string; approvalsTarget: number }[];
    trustline?: { contractId?: string; symbol?: string; address?: string };
  }) {
    return this.call<UnsignedTxResponse>("POST", "/escrow/single-release/v2/deploy", body);
  }

  /** POST /escrow/single-release/v2/fund → unsigned fund tx. */
  fundEscrow(body: { contractId: string; signer: string; amount: number }) {
    return this.call<UnsignedTxResponse>("POST", "/escrow/single-release/v2/fund", body);
  }

  /** POST /escrow/single-release/v2/release-funds → unsigned release tx. */
  releaseFunds(body: { contractId: string; releaseSigner: string; milestoneIndexes: number[] }) {
    return this.call<UnsignedTxResponse>("POST", "/escrow/single-release/v2/release-funds", body);
  }

  /** POST /stellar/send-transaction — submit locally-signed XDR. */
  sendTransaction(signedXdr: string) {
    return this.call<{ hash?: string; status?: string }>("POST", "/stellar/send-transaction", { signedXdr });
  }

  /** GET /escrows/{contractId} — read-model status. */
  getEscrow(contractId: string) {
    return this.call<Record<string, unknown>>("GET", `/escrows/${encodeURIComponent(contractId)}`);
  }
}
