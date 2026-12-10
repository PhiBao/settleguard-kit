/**
 * T03 spike: real Gaian v2 signed flow against sandbox.
 * Without GAIAN_API_KEY/GAIAN_HMAC_SECRET it records BLOCKED evidence
 * (endpoint reachability probe with dummy signing) instead of faking success.
 * Run: pnpm spike:gaian
 */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { GaianClient, VIETQR_SANDBOX } from "../src/gaian/client";

async function main() {
  const client = new GaianClient();
  console.log(JSON.stringify({ spike: "gaian", baseUrl: client.baseUrl, configured: client.isConfigured(), at: new Date().toISOString() }));

  if (!client.isConfigured()) {
    // Reachability probe: a correctly-shaped signed request with dummy creds
    // must reach the gateway (401 AUTH_FAILED), proving path + signing shape.
    const probe = new GaianClient({ apiKey: "gaian_pub_spike_probe", secret: "spike-probe-secret-do-not-use" });
    try {
      const res = await probe.parseQr({ qrString: VIETQR_SANDBOX });
      console.log(JSON.stringify({ probe: "parseQr(dummy creds)", httpStatus: res.httpStatus, success: res.success, error: res.error, requestId: res.requestId }));
    } catch (e) {
      console.log(JSON.stringify({ probe: "parseQr(dummy creds)", error: String(e) }));
    }
    console.log(JSON.stringify({ result: "BLOCKED_NO_KEYS", fallback: "KEEP_GAIAN_CLIENT_REAL_CODE_PATH; settlement leg activates with sandbox keys. Escrow+Reflector legs run on Stellar testnet meanwhile. See docs/spikes/gaian.md" }));
    return;
  }

  const parsed = await client.parseQr({ qrString: VIETQR_SANDBOX });
  console.log(JSON.stringify({ step: "parseQr", httpStatus: parsed.httpStatus, success: parsed.success, data: parsed.data, error: parsed.error }));
  if (!parsed.success) { console.log(JSON.stringify({ result: "FAIL_PARSE_QR" })); process.exit(1); }

  // Gaian requires exactly one identity field (walletAddress/userId/email).
  // Use the demo Stellar funder G... address as both identity and payer.
  const funderSecret = process.env.DEMO_FUNDER_SECRET;
  if (!funderSecret) { console.log(JSON.stringify({ result: "BLOCKED_NO_FUNDER", note: "DEMO_FUNDER_SECRET required for Gaian identity/fromAddress" })); process.exit(1); }
  const { Keypair } = await import("@stellar/stellar-sdk");
  const funder = Keypair.fromSecret(funderSecret).publicKey();
  const quote = await client.createQuote({
    qrString: VIETQR_SANDBOX, amount: 250000, chainId: 148, settlementCurrency: "USDC",
    walletAddress: funder, fromAddress: funder,
  });
  console.log(JSON.stringify({ step: "createQuote", httpStatus: quote.httpStatus, success: quote.success, data: quote.data, error: quote.error }));
  if (!quote.success) { console.log(JSON.stringify({ result: "FAIL_QUOTE" })); process.exit(1); }

  console.log(JSON.stringify({ result: "PARTIAL_OK_QUOTE_CREATED", note: "Place/Verify/Status require a signed Stellar payment with order memo; exercised in T15 end-to-end flow.", quoteId: (quote.data as { quoteId?: string })?.quoteId }));
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e) })); process.exit(1); });
