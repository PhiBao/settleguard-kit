import { Keypair, TransactionBuilder, Horizon, Transaction } from "@stellar/stellar-sdk";
import { GaianClient } from "./client";
import { GaianGateway, toQuoteReceipt } from "./gateway";
import type { QuoteReceipt } from "@/intents/contracts";
import { persistEnvLocal } from "../../scripts/persist-env";

/**
 * Real Gaian v2 settlement on SANDBOX with Stellar TESTNET settlement.
 * - One sandbox user is provisioned (KYC + wallet) and its id cached in .env.local.
 * - Quote (120s) → Order (XLM path payment, no USDC balance needed) → sign the
 *   returned XDR EXACTLY as returned → submit via Horizon testnet → Verify → poll
 *   until terminal. Returns statusLabel `completed` only on real completion.
 * Safety: baseUrl defaults to sandbox; never point this at production (real fiat).
 */

export interface SettlementExecution {
  quote: QuoteReceipt;
  orderId: string;
  verifyStatus: number;
  terminalStatus: number;
  statusLabel: string;
  chainTxHash: string;
}

const KYC = {
  firstName: "Demo", lastName: "User", dateOfBirth: "1990-01-01",
  nationality: "US", countryOfResidence: "VN", type: "ID_CARD",
  expiryDate: "2030-01-01", addressLine1: "123 Test Street", city: "Ho Chi Minh City",
  occupation: "OCC9",
};

export class GaianSettlement {
  constructor(
    private client: GaianClient = new GaianClient(),
    private horizonUrl = process.env.STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org",
  ) {
    if (!this.horizonUrl.includes("testnet")) throw new Error("Gaian settlement demo requires testnet Horizon");
    if (this.client.baseUrl.includes("api.gaian.network")) throw new Error("Refusing production Gaian base URL for demo settlement");
  }

  /** Provision/reuse a sandbox user; returns userId. Writes only a non-secret id. */
  async ensureUser(funderPublic: string): Promise<string> {
    const cached = process.env.GAIAN_DEMO_USER_ID;
    const markets = async (id: string) => (await this.client.getUserMarkets(id)).data as { markets?: Record<string, { status?: string }> } | undefined;
    if (cached) {
      const m = await markets(cached);
      if (m?.markets?.VN?.status === "APPROVED") {
        // Link the current payer wallet too (e.g. escrow account); 409 = already linked.
        await this.client.createUserWallet(cached, funderPublic, "stellar").catch(() => undefined);
        return cached;
      }
    }
    const created = await this.client.createUser();
    const userId = (created.data as { userId?: string } | undefined)?.userId;
    if (!userId) throw new Error(`Gaian createUser failed (${created.httpStatus}): ${created.error?.message ?? ""}`);
    await this.client.createUserWallet(userId, funderPublic, "stellar");
    const stamp = Date.now().toString();
    const kyc = await this.client.submitKyc(userId, { ...KYC, email: `settleguard-${stamp}@example.test`, nationalId: stamp.slice(-12) });
    if (kyc.httpStatus !== 200 || !kyc.data) throw new Error(`Gaian KYC failed (${kyc.httpStatus}): ${kyc.error?.message ?? ""}`);
    for (let i = 0; i < 15; i++) {
      const m = await markets(userId);
      if (m?.markets?.VN?.status === "APPROVED") {
        persistEnvLocal({ GAIAN_DEMO_USER_ID: userId });
        process.env.GAIAN_DEMO_USER_ID = userId;
        return userId;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("Gaian VN market not APPROVED after KYC polling");
  }

  /** Create a real sandbox quote for a QR payment (identity = provisioned userId). */
  async createQuote(qrString: string, amountFiat: number, funderPublic: string, userId: string): Promise<QuoteReceipt> {
    const res = await this.client.createQuote({
      qrString, amount: amountFiat, chainId: 148, settlementCurrency: "USDC",
      userId, fromAddress: funderPublic,
    });
    if (!res.success || !res.data) throw new Error(`Gaian createQuote failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    return toQuoteReceipt(res.data as Record<string, unknown>, res.httpStatus, res.requestId);
  }

  /** Place an order from a quote; returns the unsigned Stellar XDR + deposit/memo/sendMax. */
  async placeOrderForQuote(quote: QuoteReceipt): Promise<{ orderId: string; encodedTransaction: string; depositAddress?: string; memo?: string; sendMax?: string }> {
    const placed = await this.client.placeOrder({ quoteId: quote.quoteId, sourceAsset: "XLM" });
    if (!placed.success || !placed.data) throw new Error(`Gaian placeOrder failed (${placed.httpStatus}): ${placed.error?.code ?? ""} ${placed.error?.message ?? ""}`);
    const d = placed.data as Record<string, unknown>;
    const orderId = String(d.orderId ?? "");
    const encodedTransaction = String(d.encodedTransaction ?? "");
    if (!orderId || !encodedTransaction) throw new Error("Gaian order missing encodedTransaction");
    return {
      orderId, encodedTransaction,
      depositAddress: typeof d.depositAddress === "string" ? d.depositAddress : undefined,
      memo: typeof d.memo === "string" ? d.memo : undefined,
      sendMax: d.sendMax != null ? String(d.sendMax) : undefined,
    };
  }

  /** Sign the order's XDR exactly as returned, submit to Horizon testnet, verify + poll to terminal. */
  async payExistingOrder(
    quote: QuoteReceipt,
    order: { orderId: string; encodedTransaction: string },
    signerSecret: string,
  ): Promise<SettlementExecution> {
    const tx = TransactionBuilder.fromXDR(order.encodedTransaction, "Test SDF Network ; September 2015") as Transaction;
    tx.sign(Keypair.fromSecret(signerSecret));
    const server = new Horizon.Server(this.horizonUrl);
    const submitted = await server.submitTransaction(tx);
    const chainTxHash = submitted.hash;

    const gw = new GaianGateway(this.client);
    const verify = await gw.verifyOrder(order.orderId, chainTxHash);
    if (verify.kind === "failed") throw new Error(`Gaian verify FAILED: ${verify.reasonCode ?? verify.message}`);
    let statusLabel = verify.kind === "verified" ? "verified" : "pending";
    let terminalStatus = 4;
    for (let i = 0; i < 20; i++) {
      const poll = await gw.pollStatus(order.orderId);
      terminalStatus = poll.status;
      statusLabel = poll.statusLabel;
      if (poll.terminal) break;
      await new Promise((r) => setTimeout(r, 4000));
    }
    if (terminalStatus !== 10) throw new Error(`Gaian settlement not completed (status=${terminalStatus} ${statusLabel})`);
    return {
      quote: { ...quote, orderId: order.orderId, transactionHash: chainTxHash, orderStatusLabel: statusLabel },
      orderId: order.orderId, verifyStatus: verify.kind === "verified" ? 1 : 0,
      terminalStatus, statusLabel, chainTxHash,
    };
  }

  /** Place order, pay on Stellar testnet, verify and poll to terminal (legacy single-call path). */
  async payAndVerify(quote: QuoteReceipt, funderSecret: string): Promise<SettlementExecution> {
    const order = await this.placeOrderForQuote(quote);
    return this.payExistingOrder(quote, order, funderSecret);
  }
}

export const gaianSettlement = new GaianSettlement();
