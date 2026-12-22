import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function shot(p: Page, name: string) {
  if (process.env.WI_STILLS)
    await p.screenshot({
      path: process.env.WI_STILLS + "/" + name + ".jpg",
      quality: 91,
    });
}
async function open(p: Page, s: string, flat = false, escape = false) {
  await p.addInitScript(
    ({ flat }) => {
      const rand = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = <T extends ArrayBufferView | null>(b: T) => {
        if (b instanceof Uint8Array && b.length === 32) b.fill(48);
        else if (b) rand(b);
        return b;
      };
      localStorage.setItem(
        "wi:display",
        JSON.stringify({ Motion: "Reduced", Graphics: flat ? "2D" : "Auto" }),
      );
    },
    { flat },
  );
  await p.goto("/");
  await btn(p, "Start practice").click();
  await btn(p, "Practice").click();
  if (s === "Last red") {
    await p.getByText("Compare earlier finales").click();
    await btn(p, escape ? "Final escape" : "Final duel").click();
  } else await btn(p, s).click();
  await expect(p.locator("main")).toHaveClass(flat ? /flat/ : /space/);
  await expect(p.locator(".forecast")).toBeVisible();
  await p.waitForTimeout(360);
}
test("Collapse separates the move from the strike, previews danger and protects clues", async ({
  page: p,
}) => {
  await open(p, "Collapse");
  await shot(p, "move");
  await btn(p, "Clues & rules").click();
  await expect(p.getByRole("dialog")).toContainText("Spell history");
  await p.keyboard.press("Escape");
  const tile = p.locator(".tile").nth(5);
  await tile.focus();
  await p.keyboard.press("Enter");
  await expect(p.locator(".previewable")).not.toHaveCount(0);
  await shot(p, "range");
  await btn(p, "Lock move").click();
  await expect(p.locator("main")).toHaveAttribute("data-step", "9");
  await expect(btn(p, "Hold · 1 credit")).toBeEnabled();
  await p.locator(".tile").nth(7).focus();
  await p.keyboard.press("Enter");
  await expect(p.locator(".lens")).toContainText("C2");
  await expect(p.locator(".blastRisk")).not.toHaveCount(0);
  await shot(p, "attack");
  await btn(p, "Hold · 1 credit").click();
  await shot(p, "hold");
  await btn(p, "Lock hold").click();
  await expect(p.locator(".recap")).toBeVisible();
  await shot(p, "wave");
});
test("two-step flight opens only positions with a reachable stone", async ({
  page: p,
}) => {
  await open(p, "Extended flight", true);
  await expect(p.locator(".legal")).toHaveCount(2);
  await expect(p.locator(".tile").nth(2)).toBeEnabled();
  await expect(p.locator(".tile").nth(7)).toBeEnabled();
  await shot(p, "edge");
  await p.locator(".tile").nth(2).click();
  await btn(p, "Lock move").click();
  await expect(p.locator(".tile").nth(4)).toBeEnabled();
  await expect(p.locator(".tile").nth(9)).toBeDisabled();
});
test("last red uses private signals and two feints per wizard", async ({
  page: p,
}) => {
  await open(p, "Last red");
  await expect(p.locator(".finalPulse")).toBeVisible();
  await shot(p, "duel");
  await btn(p, "Left").click();
  await expect(p.locator("main")).toHaveAttribute("data-step", "11");
  await expect(p.locator(".pulseChoices button").last()).toBeEnabled();
  await shot(p, "feint");
  await p.locator(".pulseChoices button").last().click();
  await expect(p.locator("main")).toHaveAttribute("data-step", "12");
  await expect(p.locator(".lit")).toHaveCount(1);
  await shot(p, "score");
  for (let i = 0; i < 4; i++) {
    if ((await p.locator("main").getAttribute("data-step")) === "3") break;
    await p.locator(".pulseChoices button").first().click();
  }
  await expect(p.locator(".roundLabel")).toHaveText("Victory");
  await expect(p.locator(".results")).toBeVisible();
  await btn(p, "Turn history").click();
  await expect(p.locator(".exchangeRow").first()).toContainText(
    "Elio cast · left → right",
  );
  await expect(p.locator(".exchangeRow").last()).toContainText(/2–[01]|[01]–2/);
  await expect(p.getByRole("dialog")).toContainText("Elio at B2");
  await expect(p.getByRole("dialog")).not.toContainText(" held");
  await shot(p, "duel-history");
  await p.keyboard.press("Escape");
  const rematch = btn(p, "Rematch");
  const box = await rematch.boundingBox();
  await p.mouse.move(box!.x + box!.width / 2, box!.y + box!.height - 1);
  await p.waitForTimeout(500);
  expect(await rematch.boundingBox()).toEqual(box);
  await rematch.click();
  await expect(p.locator(".intro")).toContainText("Round 1");
});
test("Final escape uses a separate move without requiring a strike", async ({
  page: p,
}) => {
  await open(p, "Last red", true, true);
  await p.locator(".tile").nth(0).click();
  await btn(p, "Lock move").click();
  await expect(p.locator("main")).toHaveAttribute("data-step", /^(3|10)$/);
});
test("Collapse layouts keep the choice panel and controls on screen", async ({
  page: p,
}) => {
  await open(p, "Collapse");
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(230);
    await shot(p, "laptop-" + width);
    const boxes = await p.evaluate(() =>
      [".forecast", ".bar", ".intro", ".legend", ".chat", ".roster"].map(
        (sel) => {
          const el = document.querySelector(sel)!,
            b = el.getBoundingClientRect();
          return [b.x, b.y, b.right, b.bottom];
        },
      ),
    );
    for (const [x, y, r, b] of boxes) {
      expect(x).toBeGreaterThanOrEqual(-1);
      expect(y).toBeGreaterThanOrEqual(-1);
      expect(r).toBeLessThanOrEqual(width + 1);
      expect(b).toBeLessThanOrEqual(height + 1);
    }
    expect(boxes[3][1]).toBeGreaterThan(boxes[0][3]);
    expect(boxes[4][0]).toBeGreaterThan(boxes[1][2]);
  }
});
