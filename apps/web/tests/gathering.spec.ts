import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const v4 = "73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un";
const v3 = "A3k2aBuhVmJTxRY5euwoCWFLFMErRNdfdbWa313AqBzG";
const address = "8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3";
const source = JSON.parse(
  readFileSync("../../tests/fixtures/" + address + ".json", "utf8"),
);
for (const legacy of [true, false]) {
  test(
    legacy
      ? "an old open lobby cannot accept deposits when v4 is unavailable"
      : "new lobby reflects real seats, hides invitations at six and respects reduced motion",
    async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      let count = 3;
      await page.route("https://rpc.magicblock.app/**", async (route) => {
        const { id, method, params } = route.request().postDataJSON();
        if (method === "getMultipleAccounts") {
          expect(params[0][0]).toBe(v4);
          return route.fulfill({
            json: {
              jsonrpc: "2.0",
              id,
              result: { context: { slot: 1 }, value: [null, null] },
            },
          });
        }
        const vault = Buffer.from(source.vault, "base64"),
          arena = Buffer.from(source.arena, "base64");
        vault[48] = legacy ? 3 : 4;
        vault[49] = 0;
        vault[58] = count;
        vault.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000) + 100), 50);
        // Turn the recorded aborted arena back into the pre-play phase.
        arena[465] = 0;
        const value = {
          owner: legacy ? v3 : v4,
          data: [
            (params[0] === address ? vault : arena).toString("base64"),
            "base64",
          ],
          executable: false,
          lamports: 1,
          rentEpoch: 1,
        };
        return route.fulfill({
          json: { jsonrpc: "2.0", id, result: { context: { slot: 1 }, value } },
        });
      });
      await page.goto("/#" + address);
      await expect(page.getByRole("alert")).toContainText(
        "Last Curse is unavailable",
      );
      await expect(
        page.getByText(/Classic · v2|Collapse trial · v3/),
      ).toHaveCount(0);
      await page.getByRole("button", { name: "Watch match" }).click();
      if (legacy) {
        await expect(page.locator(".notice")).toContainText("retired rules");
        await expect(page.locator(".ritual")).toHaveCount(0);
        return;
      }
      await expect(page.locator(".summoned.joined")).toHaveCount(3);
      await expect(page.locator(".medallion .actor")).toHaveCount(0);
      await expect(page.getByText("Copy match link")).toBeVisible();
      count = 6;
      await expect(page.locator(".summoned.joined")).toHaveCount(6);
      await expect(page.locator(".ritualStatus")).toContainText("6 of 6");
      await expect(page.getByText("Copy match link")).toHaveCount(0);
    },
  );
}
