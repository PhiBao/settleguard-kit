import crypto from "node:crypto";
import { GaianClient } from "./client";

/** Quote/order receipt (kit-owned shape; structurally compatible with app contracts). */
export interface GaianQuoteReceipt {
  quoteId: string;
  orderId?: string;
  fiatAmount: number;
  fiatCurrency: string;
  settlementAmount: string;
  settlementCurrency: string;
  exchangeRate?: string;
  protocolFeeUsd?: string;
  minimumFeeUsd?: string;
  expiresAt: string;
  requestId?: string;
  httpStatus: number;
  depositAddress?: string;
  memo?: string;
  sendMax?: string;
  orderStatusLabel?: string;
  transactionHash?: string;
}
export type QuoteReceipt = GaianQuoteReceipt;

/**
 * Gaian gateway: typed operations over GaianClient.
 * - Quote is single-use, 120s TTL (docs).
 * - Verify returns HTTP 200 even on pending/failed: branch on data.status
 *   (0 pending resubmit same hash, 1 verified, 2 failed).
 * - Webhooks: `sha256=` HMAC(secret, `${timestamp}.${rawBody}`) hex over RAW
 *   bytes; replay window + delivery-id dedupe on top. Source:
 *   https://developer.gaian.network/guides/webhooks
 */

export type VerifyResult =
  | { kind: "verified"; orderId: string; statusLabel?: string }
  | { kind: "pending"; orderId: string; message?: string }
  | { kind: "failed"; orderId: string; reasonCode?: string; message?: string };

export function toQuoteReceipt(data: Record<string, unknown>, httpStatus: number, requestId?: string): GaianQuoteReceipt {
  return {
    quoteId: String(data.quoteId ?? ""),
    orderId: typeof data.orderId === "string" ? data.orderId : undefined,
    fiatAmount: Number(data.fiatAmount ?? 0),
    fiatCurrency: String(data.fiatCurrency ?? ""),
    settlementAmount: String(data.settlementAmount ?? ""),
    settlementCurrency: String(data.settlementCurrency ?? "USDC"),
    exchangeRate: data.exchangeRate != null ? String(data.exchangeRate) : undefined,
    protocolFeeUsd: data.protocolFeeUsd != null ? String(data.protocolFeeUsd) : undefined,
    minimumFeeUsd: data.minimumFeeUsd != null ? String(data.minimumFeeUsd) : undefined,
    expiresAt: String(data.expiresAt ?? ""),
    requestId,
    httpStatus,
    depositAddress: typeof data.depositAddress === "string" ? data.depositAddress : undefined,
    memo: typeof data.memo === "string" ? data.memo : undefined,
    sendMax: data.sendMax != null ? String(data.sendMax) : undefined,
    orderStatusLabel: typeof data.statusLabel === "string" ? data.statusLabel : undefined,
    transactionHash: typeof data.transactionHash === "string" ? data.transactionHash : undefined,
  };
}

export class GaianGateway {
  constructor(readonly client: GaianClient = new GaianClient()) {}

  isConfigured() {
    return this.client.isConfigured();
  }

  async parseQr(body: { qrString: string; country?: string; userId?: string }) {
    const res = await this.client.parseQr(body);
    if (!res.success) throw new Error(`Gaian parseQr failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    return res.data as Record<string, unknown>;
  }

  async createQuote(body: Parameters<GaianClient["createQuote"]>[0]): Promise<QuoteReceipt> {
    const res = await this.client.createQuote(body);
    if (!res.success || !res.data) throw new Error(`Gaian createQuote failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    return toQuoteReceipt(res.data as Record<string, unknown>, res.httpStatus, res.requestId);
  }

  async placeOrder(quoteId: string, sourceAsset?: "USDC" | "XLM"): Promise<QuoteReceipt> {
    const res = await this.client.placeOrder({ quoteId, sourceAsset });
    if (!res.success || !res.data) throw new Error(`Gaian placeOrder failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    return toQuoteReceipt(res.data as Record<string, unknown>, res.httpStatus, res.requestId);
  }

  async verifyOrder(orderId: string, transactionHash: string): Promise<VerifyResult> {
    const res = await this.client.verifyOrder(orderId, transactionHash);
    if (!res.success || !res.data) throw new Error(`Gaian verifyOrder failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    const d = res.data as Record<string, unknown>;
    const status = Number(d.status);
    if (status === 1) return { kind: "verified", orderId, statusLabel: String(d.statusLabel ?? "verified") };
    if (status === 2) return { kind: "failed", orderId, reasonCode: typeof d.reasonCode === "string" ? d.reasonCode : undefined, message: String(d.message ?? "") };
    return { kind: "pending", orderId, message: String(d.message ?? "transaction not found yet; resubmit same hash") };
  }

  async pollStatus(orderId: string): Promise<{ status: number; statusLabel: string; terminal: boolean; data: Record<string, unknown> }> {
    const res = await this.client.getOrderStatus(orderId);
    if (!res.success || !res.data) throw new Error(`Gaian getOrderStatus failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    const d = res.data as Record<string, unknown>;
    const status = Number(d.status);
    return { status, statusLabel: String(d.statusLabel ?? ""), terminal: [10, 20, 21, 22].includes(status), data: d };
  }
}

/** Verify `sha256=` hex HMAC over `${timestamp}.${rawBody}` in constant time. */
export function verifyGaianWebhookSignature(opts: {
  secret: string; timestamp: string; rawBody: string; signatureHeader: string;
}): boolean {
  if (!opts.secret || !opts.signatureHeader) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", opts.secret).update(`${opts.timestamp}.${opts.rawBody}`).digest("hex");
  if (expected.length !== opts.signatureHeader.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(opts.signatureHeader));
}

export function webhookTimestampFresh(timestampSec: number, nowSec: number, toleranceSec = 300): boolean {
  return Math.abs(nowSec - timestampSec) <= toleranceSec;
}
