import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { canonicalBody, GaianClient, GaianNotConfiguredError, signGaianRequest, VIETQR_SANDBOX } from "@/gaian/client";

describe("gaian signing (deterministic, independent recomputation)", () => {
  it("canonicalBody sorts top-level keys and compacts", () => {
    expect(canonicalBody({ b: 1, a: "x" })).toBe('{"a":"x","b":1}');
    expect(canonicalBody(null)).toBe("");
    expect(canonicalBody(undefined)).toBe("");
  });

  it("signature matches HMAC-SHA256 base64url-with-padding over apiKey+method+path+query+body+ts", () => {
    const body = canonicalBody({ qrString: VIETQR_SANDBOX });
    const { timestamp, signature } = signGaianRequest({
      apiKey: "gaian_pub_test", secret: "s3cret", method: "POST", path: "/api/v2/parseQr", body, timestamp: "1700000000",
    });
    const expected = crypto.createHmac("sha256", "s3cret")
      .update("gaian_pub_testPOST/api/v2/parseQr" + body + "1700000000")
      .digest("base64").replace(/\+/g, "-").replace(/\//g, "_");
    expect(timestamp).toBe("1700000000");
    expect(signature).toBe(expected);
    expect(signature.endsWith("=")).toBe(true); // padding kept per docs
  });

  it("throws GAIAN_NOT_CONFIGURED without keys (never fakes)", async () => {
    const c = new GaianClient({ apiKey: "", secret: "" });
    expect(c.isConfigured()).toBe(false);
    await expect(c.parseQr({ qrString: VIETQR_SANDBOX })).rejects.toBeInstanceOf(GaianNotConfiguredError);
  });

  it("sends signed headers + canonical body through injected fetch", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ success: true, requestId: "req_1", data: { isValid: true } }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const c = new GaianClient({ apiKey: "k1", secret: "shh", fetchFn: fakeFetch });
    const res = await c.parseQr({ qrString: VIETQR_SANDBOX });
    expect(res.success).toBe(true);
    expect(seen!.url).toContain("/api/v2/parseQr");
    const h = seen!.init.headers as Record<string, string>;
    expect(h["X-Gaian-Key"]).toBe("k1");
    expect(h["X-Gaian-Signature"]).toMatch(/^[A-Za-z0-9\-_]+={0,2}$/);
    expect(seen!.init.body).toBe(canonicalBody({ qrString: VIETQR_SANDBOX }));
  });
});
