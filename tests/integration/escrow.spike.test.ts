import { describe, expect, it } from "vitest";
import { Asset, Keypair, Networks, Operation, TransactionBuilder, Account } from "@stellar/stellar-sdk";
import { signXdrExactly, TrustlessClient, TrustlessNotConfiguredError } from "@/escrow/client";

describe("trustless client", () => {
  it("throws TRUSTLESS_NOT_CONFIGURED without key (never fakes)", async () => {
    const c = new TrustlessClient({ apiKey: "" });
    await expect(c.deployEscrow({
      signer: "GA5Z", engagementId: "E1", title: "t", description: "d",
      roles: { approvers: [], serviceProviders: [], platform: "GA5Z", releaseSigners: [], disputeResolvers: [], receiver: "GA5Z", admin: "GB5Z" },
      amount: 1, platformFee: 0,
    })).rejects.toBeInstanceOf(TrustlessNotConfiguredError);
  });

  it("posts deploy with x-api-key to the v2 path via injected fetch", async () => {
    let seenUrl = ""; let seenHeaders: Record<string, string> = {};
    const fakeFetch = (async (url: string, init: RequestInit) => {
      seenUrl = url; seenHeaders = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ unsignedXdr: "AAAA", txHash: "deadbeef", contractId: "CA5Z" }), { status: 200 });
    }) as typeof fetch;
    const c = new TrustlessClient({ apiKey: "k-test", fetchFn: fakeFetch });
    const res = await c.deployEscrow({
      signer: "GA5Z", engagementId: "E1", title: "t", description: "d",
      roles: { approvers: ["GA5Z"], serviceProviders: ["GA5Z"], platform: "GA5Z", releaseSigners: ["GA5Z"], disputeResolvers: ["GA5Z"], receiver: "GA5Z", admin: "GB5Z" },
      amount: 1000, platformFee: 1,
      milestones: [{ description: "m", status: "pending", approvalsTarget: 1 }],
    });
    expect(res.status).toBe(200);
    expect(res.json.contractId).toBe("CA5Z");
    expect(seenUrl).toContain("/escrow/single-release/v2/deploy");
    expect(seenHeaders["x-api-key"]).toBe("k-test");
  });

  it("signXdrExactly signs without re-preparing (fee/sequence preserved)", () => {
    const kp = Keypair.random();
    const src = new Account(kp.publicKey(), "0");
    const tx = new TransactionBuilder(src, { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.payment({ destination: kp.publicKey(), asset: Asset.native(), amount: "1" }))
      .setTimeout(0)
      .build();
    const signed = signXdrExactly(tx.toXDR(), kp.secret(), Networks.TESTNET);
    const parsed = TransactionBuilder.fromXDR(signed, Networks.TESTNET);
    expect(parsed.signatures.length).toBe(1);
    expect(Buffer.from(parsed.hash()).toString("hex")).toBe(Buffer.from(tx.hash()).toString("hex")); // same tx hash: not re-prepared
  });
});
