import { Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";

/**
 * Trustless Work client — v1 (dev.api, Stellar Testnet; the provisioned key)
 * and v2 (beta.api) dialects. Every mutating endpoint returns unsigned XDR;
 * the CALLER signs locally and submits. The API never holds keys.
 * v1 sources: https://docs.trustlesswork.com/trustless-work/api-rest/deploy/initialize-escrow.md
 * v2 source: https://docs.trustlesswork.com/trustless-work/v2-en/api-rest/introduction
 * Auth: `x-api-key` header. Version is selected by base URL (beta => v2).
 */

export type TrustlessVersion = "v1" | "v2";

export interface UnsignedTxResponse {
  unsignedXdr: string;
  txHash: string;
  contractId?: string | null;
}

/** v1 build responses carry `unsignedTransaction`; send responses carry status/message (+contractId on deploy). */
export interface V1UnsignedResponse {
  status: string;
  unsignedTransaction: string;
}
export interface V1SendResponse {
  status: string;
  message?: string;
  contractId?: string;
  hash?: string;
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

/** Hash of a signed tx XDR (v1 send responses omit the hash; derive it locally). */
export function txHashOf(signedXdr: string, passphrase: string): string {
  const tx = TransactionBuilder.fromXDR(signedXdr, passphrase) as Transaction;
  return Buffer.from(tx.hash()).toString("hex");
}

export class TrustlessClient {
  readonly baseUrl: string;
  private apiKey: string;
  private fetchFn: typeof fetch;

  constructor(opts?: { baseUrl?: string; apiKey?: string; fetchFn?: typeof fetch }) {
    this.baseUrl = (opts?.baseUrl ?? process.env.TRUSTLESS_BASE_URL ?? "https://dev.api.trustlesswork.com").replace(/\/$/, "");
    this.apiKey = opts?.apiKey ?? process.env.TRUSTLESS_API_KEY ?? "";
    this.fetchFn = opts?.fetchFn ?? fetch;
  }

  version(): TrustlessVersion {
    return this.baseUrl.includes("beta.") ? "v2" : "v1";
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

  /** GET /escrows/{contractId} — read-model status (v2). */
  getEscrow(contractId: string) {
    return this.call<Record<string, unknown>>("GET", `/escrows/${encodeURIComponent(contractId)}`);
  }

  // ---- v1 (dev.api.trustlesswork.com) ----

  /** POST /deployer/single-release — v1 deploy build. Roles use singular fields (platformAddress). */
  deployEscrowV1(body: {
    signer: string; engagementId: string; title: string; description: string;
    roles: { approver: string; serviceProvider: string; platformAddress: string; releaseSigner: string; disputeResolver: string; receiver: string };
    amount: number; platformFee: number;
    milestones: { description: string; status: string; approved: boolean }[];
    trustline: { address: string; symbol: string };
  }) {
    return this.call<V1UnsignedResponse>("POST", "/deployer/single-release", body);
  }

  /** POST /escrow/single-release/fund-escrow (v1). */
  fundEscrowV1(body: { contractId: string; signer: string; amount: number }) {
    return this.call<V1UnsignedResponse>("POST", "/escrow/single-release/fund-escrow", body);
  }

  /** POST /escrow/single-release/approve-milestone (v1). */
  approveMilestoneV1(body: { contractId: string; milestoneIndex: string; approver: string }) {
    return this.call<V1UnsignedResponse>("POST", "/escrow/single-release/approve-milestone", body);
  }

  /** POST /escrow/single-release/release-funds (v1). */
  releaseFundsV1(body: { contractId: string; releaseSigner: string }) {
    return this.call<V1UnsignedResponse>("POST", "/escrow/single-release/release-funds", body);
  }

  /** POST /escrow/single-release/dispute-escrow (v1). Signer must not be the dispute resolver. */
  disputeEscrowV1(body: { contractId: string; signer: string }) {
    return this.call<V1UnsignedResponse>("POST", "/escrow/single-release/dispute-escrow", body);
  }

  /** POST /escrow/single-release/resolve-dispute (v1). Distributions are {address, amount} objects summing to balance. */
  resolveDisputeV1(body: { contractId: string; disputeResolver: string; distributions: { address: string; amount: number }[] }) {
    return this.call<V1UnsignedResponse>("POST", "/escrow/single-release/resolve-dispute", body);
  }

  /** POST /helper/send-transaction (v1) — submit locally-signed XDR. */
  sendTransactionV1(signedXdr: string) {
    return this.call<V1SendResponse>("POST", "/helper/send-transaction", { signedXdr });
  }
}
