import { GaianClient } from "./client";
import { toQuoteReceipt } from "./gateway";
import type { QuoteReceipt } from "@/intents/contracts";

/**
 * Direct Bank Transfer helpers (Gaian, PRODUCTION ONLY — no sandbox).
 * Flow: List banks → Verify account → Direct quote → Place order (shared
 * /api/v2/orders) → Verify → Poll. Verify-account never hard-fails:
 * `valid:false` is a normal 200 result and must be surfaced, not thrown.
 * Source: https://developer.gaian.network/guides/direct-bank-transfer
 */

export interface BankVerifyResult {
  valid: boolean;
  accountName: string | null;
  accountNumber: string;
  code: string;
  country: string;
}

export class BankAccountInvalidError extends Error {
  code = "BANK_ACCOUNT_INVALID";
  constructor(detail: string) {
    super(`BANK_ACCOUNT_INVALID: ${detail}`);
  }
}

export class GaianBank {
  constructor(private client: GaianClient = new GaianClient()) {}

  async verifyAccount(body: { accountNumber: string; code: string; country: string }): Promise<BankVerifyResult> {
    const res = await this.client.verifyBankAccount(body);
    if (!res.success || !res.data) {
      throw new Error(`Gaian verifyBankAccount failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    }
    const d = res.data as unknown as BankVerifyResult;
    return { valid: d.valid === true, accountName: d.accountName ?? null, accountNumber: d.accountNumber, code: d.code, country: d.country };
  }

  async createDirectQuote(body: Parameters<GaianClient["createDirectQuote"]>[0]): Promise<QuoteReceipt> {
    const res = await this.client.createDirectQuote(body);
    if (!res.success || !res.data) {
      throw new Error(`Gaian createDirectQuote failed (${res.httpStatus}): ${res.error?.code ?? ""} ${res.error?.message ?? ""}`);
    }
    return toQuoteReceipt(res.data as Record<string, unknown>, res.httpStatus, res.requestId);
  }

  /** Verify then quote; throws BankAccountInvalidError when valid=false (exact cause, no quote). */
  async verifyThenQuote(body: Parameters<GaianClient["createDirectQuote"]>[0]): Promise<{ verified: BankVerifyResult; quote: QuoteReceipt }> {
    const verified = await this.verifyAccount({ accountNumber: body.accountNumber, code: body.code, country: body.country });
    if (!verified.valid) {
      throw new BankAccountInvalidError(`account ${body.accountNumber} at bank ${body.code} (${body.country}) not valid/recognized`);
    }
    const quote = await this.createDirectQuote(body);
    return { verified, quote };
  }
}
