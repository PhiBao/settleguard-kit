import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

function seededBundles() {
  const dir = path.join(process.cwd(), "proof");
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as { intentId: string; intent: { state: string }; escrow?: { lockTxHash?: string; releaseTxHash?: string; refundTxHash?: string }; fixtures?: string[] });
}

test("home shows create form + honest empty/ledger state", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("SETTLEGUARD")).toBeVisible();
  await expect(page.getByRole("button", { name: /Create guarded intent/ })).toBeVisible();
});

test("seeded SETTLED and REFUNDED bundles render with tx proof (live seed, T15)", async ({ page }) => {
  const bundles = seededBundles();
  const settled = bundles.find((b) => b.intent.state === "SETTLED");
  const refunded = bundles.find((b) => b.intent.state === "REFUNDED");
  test.skip(!settled || !refunded, "proof bundles missing — run scripts/seed-demo.ts first");

  await page.goto(`/verify/${settled!.intentId}`);
  await expect(page.getByText("SETTLED")).toBeVisible();
  await expect(page.locator(`a[href*="${settled!.escrow!.releaseTxHash}"]`)).toBeVisible();

  await page.goto(`/verify/${refunded!.intentId}`);
  await expect(page.getByText("REFUNDED")).toBeVisible();
  await expect(page.locator(`a[href*="${refunded!.escrow!.refundTxHash}"]`)).toBeVisible();
  // Fixture disclosure is visible, never hidden
  await expect(page.getByText(/Disclosed demo fixtures/)).toBeVisible();
});
