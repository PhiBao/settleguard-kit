import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { computeFystackSignature, FystackClient, FystackNotConfiguredError } from "@/custody/client";

describe("fystack spike", () => {
  it("signature = base64(hex(HMAC(canonical))) per docs", () => {
    const got = computeFystackSignature({ secret: "shh", method: "POST", path: "/api/v1/wallets", timestamp: "1700000000", body: '{"name":"x"}' });
    const hex = crypto.createHmac("sha256", "shh").update("method=POST&path=/api/v1/wallets&timestamp=1700000000&body={\"name\":\"x\"}").digest("hex");
    expect(got).toBe(Buffer.from(hex, "utf8").toString("base64"));
  });

  it("throws FYSTACK_NOT_CONFIGURED without creds", async () => {
    const c = new FystackClient({ apiKey: "", secret: "" });
    await expect(c.createWallet({ name: "x", wallet_type: "mpc" })).rejects.toBeInstanceOf(FystackNotConfiguredError);
  });

  it("serializes body once and signs the exact bytes sent", async () => {
    let seenBody = ""; let seenHeaders: Record<string, string> = {};
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      seenBody = String(init.body); seenHeaders = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ success: true, code: 0 }), { status: 200 });
    }) as typeof fetch;
    const c = new FystackClient({ apiKey: "k1", secret: "shh", fetchFn: fakeFetch });
    await c.createWallet({ name: "Treasury wallet", wallet_type: "mpc" });
    const ts = seenHeaders["ACCESS-TIMESTAMP"];
    expect(seenHeaders["ACCESS-SIGN"]).toBe(computeFystackSignature({ secret: "shh", method: "POST", path: "/api/v1/wallets", timestamp: ts, body: seenBody }));
  });
});
