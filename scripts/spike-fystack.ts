/**
 * T06 spike: Fystack custody. Without credentials: correctly-signed dummy
 * probe against the real API (expect 401) + recorded KEEP/DROP decision.
 * Run: pnpm spike:fystack
 */
import { loadEnvLocal } from "./load-env";
loadEnvLocal();
import { FystackClient } from "../src/custody/client";

async function main() {
  const client = new FystackClient();
  console.log(JSON.stringify({ spike: "fystack", baseUrl: client.baseUrl, configured: client.isConfigured(), at: new Date().toISOString() }));

  if (!client.isConfigured()) {
    const probe = new FystackClient({ apiKey: "spike-probe-key", secret: "spike-probe-secret-do-not-use" });
    try {
      const res = await probe.createWallet({ name: "SettleGuard spike", wallet_type: "mpc" });
      console.log(JSON.stringify({ probe: "createWallet(dummy creds)", httpStatus: res.status, json: res.json }));
    } catch (e) {
      console.log(JSON.stringify({ probe: "createWallet(dummy creds)", error: String(e) }));
    }
    console.log(JSON.stringify({ result: "BLOCKED_NO_KEYS", decision: "DROP", reason: "No Fystack sandbox credentials in env; MVP custody = Stellar testnet demo funder. Client remains real and re-activatable. See docs/spikes/fystack.md" }));
    return;
  }

  const created = await client.createWallet({ name: "SettleGuard spike wallet", wallet_type: "mpc" });
  console.log(JSON.stringify({ step: "createWallet", httpStatus: created.status, json: created.json }));
}

main().catch((e) => { console.error(JSON.stringify({ result: "ERROR", error: String(e) })); process.exit(1); });
