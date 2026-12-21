import { test, expect, type Page } from "@playwright/test";
import { spells } from "../../../packages/sdk/src/v2.ts";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function load(p: Page, seed: number) {
  await p.addInitScript((seed) => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = <T extends ArrayBufferView | null>(b: T): T => {
      if (b instanceof Uint8Array && b.length === 32) b.fill(seed);
      else if (b) random(b);
      return b;
    };
    localStorage.setItem("wi:skip", "1");
    localStorage.setItem(
      "wi:display",
      JSON.stringify({ Cinematics: "Off", Motion: "Full" }),
    );
  }, seed);
  await p.goto("/");
  await expect(p.locator("main")).toHaveClass(/space/);
  await expect(p.locator(".seals button")).toHaveCount(3);
  await expect(p.locator(".tile")).toHaveCount(20);
}
async function capture(p: Page, name: string) {
  if (process.env.WI_STILLS)
    await p.screenshot({
      path: process.env.WI_STILLS + "/" + name + ".jpg",
      quality: 90,
    });
}
const cases: [number, number, number[]][] = [
  [0, 0, [6]],
  [1, 48, []],
  [2, 3, [7]],
  [3, 48, [6, 8, 12]],
  [4, 48, [6, 13]],
  [5, 3, [7]],
  [6, 5, [12]],
  [7, 0, []],
];
for (const [id, seed, ids] of cases)
  test(
    "Casting " + spells[id] + " uses the live board and a single payment",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      if (id % 2 === 0)
        await page.setViewportSize({ width: 1280, height: 720 });
      await load(page, seed);
      const tiles = page.locator(".tile");
      if (id === 1) {
        await tiles.nth(12).click();
        await button(page, "Lock in").click();
        await expect(page.locator(".intro")).toContainText("Round 2", {
          timeout: 19000,
        });
        await expect(page.locator('main[data-act="play"]')).toBeVisible();
      }
      if (id === 3) await capture(page, "draw");
      await button(page, spells[id]).click();
      await expect(page.locator(".spellDetail")).toBeVisible();
      if (id === 7) await button(page, "Spend 2").click();
      if (id === 1) await page.locator(".memorySpot").first().click();
      for (const i of ids) await tiles.nth(i).click();
      await expect(page.locator(".creditReadout")).toContainText(
        (id === 1 ? 2 : 1) + " / 5",
      );
      await expect(page.locator(".reading")).toContainText(spells[id]);
      await expect(page.locator('.seals [aria-disabled="true"]')).toHaveCount(
        3,
      );
      await page.mouse.move(1000, 300);
      await page.waitForTimeout(id === 1 ? 1450 : 800);
      await capture(page, "cast-" + id);
      if (id === 4) {
        await expect(tiles.nth(6)).toBeDisabled();
        await expect(tiles.nth(13)).toBeDisabled();
        await expect(page.locator(".intel")).toHaveCount(2);
      }
      if (id === 6) {
        await expect(button(page, "Lock in")).toBeDisabled();
        await button(page, "Curse").click();
        await expect(
          page.locator(".prediction").filter({ hasText: "Elio" }),
        ).toContainText("cursed C3");
        await expect(page.locator(".reading")).toContainText("Cursed");
        await page.waitForTimeout(800);
        await capture(page, "claim");
      }
      if (id === 7) {
        await tiles.nth(12).click();
        await button(page, "Lock in").click();
        await expect(page.locator(".intro")).toContainText("Borrowed Time");
        await expect(page.locator(".borrowed").first()).toBeVisible();
        await tiles.nth(14).click();
        await expect(page.locator(".chosen")).toHaveCount(1);
        await capture(page, "extra");
        await button(page, "Seal final pin").click();
      }
      expect(errors).toEqual([]);
    },
  );

test("a spell remains responsive while the owl flies, and cancellation never spends credits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await load(page, 48);
  const tile = page.locator(".tile");
  await button(page, "Forbidden Knowledge").click();
  await tile.nth(6).click();
  await button(page, "Cancel").click();
  await expect(page.locator(".creditReadout")).toContainText("3 / 5");
  await expect(page.locator(".spellTarget")).toHaveCount(0);
  await button(page, "Sacrificial Stone").click();
  for (const t of [6, 8, 12]) await tile.nth(t).click();
  const timings = await page.evaluate(async () => {
    const start = performance.now();
    const frames: number[] = [];
    let last = start;
    while (performance.now() - start < 1600) {
      await new Promise<void>((done) => requestAnimationFrame(() => done()));
      const now = performance.now();
      frames.push(now - last);
      last = now;
    }
    return {
      count: frames.length,
      median: Math.round(
        frames.sort((a, b) => a - b)[Math.floor(frames.length / 2)],
      ),
    };
  });
  console.log("Owl cast frame sample", timings);
  expect(timings.count).toBeGreaterThan(2);
  await tile.nth(2).click();
  await expect(button(page, "Lock in")).toBeEnabled();
  await expect(page.locator(".creditReadout")).toContainText("1 / 5");
});
