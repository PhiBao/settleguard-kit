import { describe, expect, it } from "vitest";
import { xdr, scValToNative } from "@stellar/stellar-sdk";
import { assetScVal, stalenessVerdict } from "@/reflector/client";

describe("reflector spike", () => {
  it("asset encoding is Vec[Symbol(variant), Symbol(ticker)] for Other", () => {
    const decoded = scValToNative(assetScVal("XLM", "Other"));
    expect(decoded).toEqual(["Other", "XLM"]);
    void xdr;
  });

  it("staleness: fresh within max age, stale beyond, future beyond tolerance", () => {
    const now = 1_700_000_100;
    expect(stalenessVerdict(now - 300, now, 3600)).toBe("FRESH");
    expect(stalenessVerdict(now - 7200, now, 3600)).toBe("STALE");
    expect(stalenessVerdict(now + 3600, now, 3600)).toBe("FUTURE");
  });
});
