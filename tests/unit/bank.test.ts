import { describe, expect, it } from "vitest";
import { GaianClient } from "@/gaian/client";
import { GaianBank, BankAccountInvalidError } from "@/gaian/bank";

function fakeFetch(handler: (url: string, body: string) => unknown) {
  return (async (url: string, init: RequestInit) => {
    const payload = handler(url, String(init.body ?? ""));
    return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

const base = { accountNumber: "1234567895", code: "970418", amount: 80, country: "VN", chainId: 148, settlementCurrency: "USDC", fromAddress: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" };

describe("gaian direct bank (production-only path; injected fetch = transport double, logic real)", () => {
  it("verifyThenQuote: valid account → direct quote mapped to QuoteReceipt", async () => {
    const fetchFn = fakeFetch((url) => {
      if (url.includes("/accounts/verify")) return { success: true, requestId: "r1", data: { country: "VN", accountNumber: "1234567895", code: "970418", valid: true, accountName: "NGUYEN VAN A" } };
      if (url.includes("/quote/direct")) return { success: true, requestId: "r2", data: { quoteId: "qt_bank1", route: { routeId: 1 }, fiatAmount: 80, fiatCurrency: "VND", settlementAmount: "0.081234", settlementCurrency: "USDC", chainId: 148, exchangeRate: "25100.5", protocolFeeUsd: "0.002", minimumFeeUsd: "0.001", qrInfo: { accountNumber: "1234567895", beneficiaryName: "NGUYEN VAN A", bankBin: "970418", country: "VN" }, expiresAt: "2026-12-10T10:00:00Z", settlementBaseUsd: "0.08", tenantFeeUsd: "0" } };
      throw new Error(`unexpected ${url}`);
    });
    const bank = new GaianBank(new GaianClient({ apiKey: "k", secret: "s", fetchFn }));
    const { verified, quote } = await bank.verifyThenQuote(base);
    expect(verified.valid).toBe(true);
    expect(verified.accountName).toBe("NGUYEN VAN A");
    expect(quote.quoteId).toBe("qt_bank1");
    expect(quote.settlementAmount).toBe("0.081234");
  });

  it("verifyThenQuote: valid=false throws BANK_ACCOUNT_INVALID and never quotes", async () => {
    let quoted = false;
    const fetchFn = fakeFetch((url) => {
      if (url.includes("/quote/direct")) quoted = true;
      return { success: true, requestId: "r1", data: { country: "VN", accountNumber: "1234567895", code: "970418", valid: false, accountName: null } };
    });
    const bank = new GaianBank(new GaianClient({ apiKey: "k", secret: "s", fetchFn }));
    await expect(bank.verifyThenQuote(base)).rejects.toBeInstanceOf(BankAccountInvalidError);
    expect(quoted).toBe(false);
  });

  it("direct quote errors propagate with Gaian code (ERR_AMOUNT_BELOW_MIN)", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ success: false, requestId: "r9", error: { code: "ERR_AMOUNT_BELOW_MIN", message: "below minimum" } }), { status: 400 })) as typeof fetch;
    const bank = new GaianBank(new GaianClient({ apiKey: "k", secret: "s", fetchFn }));
    await expect(bank.createDirectQuote(base)).rejects.toThrow(/ERR_AMOUNT_BELOW_MIN/);
  });
});
