import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function lastCurse(p: Page, predict: boolean) {
  await button(p, "Practice").click();
  await button(p, "Last curse").click();
  const tile = p.locator(".tile");
  if (predict) {
    await p.getByLabel("Predict red").selectOption("7");
    await expect(tile.nth(7).locator(".myPrediction")).toBeVisible();
  }
  await tile.nth(6).click();
  await button(p, "Lock move").click();
  if (predict)
    await expect(p.locator(".forecast")).toContainText("Your prediction · C2");
  await tile.nth(12).click();
  await button(p, "Lock smash").click();
}
test("Lyra casts the light in one short take and hands the full turn to the player", async ({
  page,
}) => {
  const obsolete: string[] = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/story/answer.jpg")) obsolete.push(req.url());
  });
  await page.goto("/");
  await button(page, "Start practice").click();
  const scene = page.locator(".prologue");
  await expect(scene.locator(".verse p")).toHaveText(
    "That’s my home. It’s falling.",
  );
  await expect(scene.locator("canvas[data-ready]")).toBeVisible();
  await expect(scene.locator(".verse p")).toHaveText(
    "Five curses are pulling it down.",
  );
  await expect(scene.locator(".verse span")).toHaveText("Lyra");
  await expect(scene.locator(".verse p")).toHaveText(
    "Take my light. Bring us home.",
  );
  await expect(scene.locator(".verse span")).toHaveText("Lyra");
  await expect(scene).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator("main")).toHaveAttribute("data-act", "play");
  await expect(page.locator(".panelHead .timer")).toHaveText("30s");
  expect(obsolete).toEqual([]);
});

test("the prologue is skippable, returns to the originating screen, and the paired ending is replayable", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.goto("/");
  await button(p, "Lyra’s story").click();
  await expect(p.locator(".prologue")).toContainText("That’s my home.");
  await p.keyboard.press("Escape");
  await expect(button(p, "Start practice")).toBeVisible();
  await button(p, "Play as Ember").click();
  await button(p, "Start practice").click();
  // A manual showing already consumed the prologue. Don't queue it again.
  await expect(p.locator("main")).toHaveAttribute("data-act", "play");
  await expect(p.locator(".cinematic")).toHaveCount(0);
  await lastCurse(p, false);
  await expect(p.locator(".lastTitle")).toHaveText("The Last Curse");
  await expect(p.locator(".waveBeat")).toContainText("Shared Victory");
  await expect(p.locator(".restoration .guardianSprite")).toHaveCount(2);
  await button(p, "Skip ending").click();
  await expect(p.locator(".results h2")).toContainText(
    "Ember & Rowan share the victory",
  );
  await expect(p.locator(".guardianTotals span")).toHaveText([
    "Ember · 0.03 SOL",
    "Rowan · 0.03 SOL",
  ]);
  await expect(p.locator(".victoryPose")).toHaveCount(2);
  await expect(button(p, "Rematch")).toBeInViewport({ ratio: 1 });
  await button(p, "Replay ending").click();
  await expect(p.locator(".restoration")).toBeVisible();
  await p.keyboard.press("Escape");
  await button(p, "Turn history").click();
  await expect(p.getByRole("dialog")).toContainText(
    "Shared victory · Equal distance",
  );
  await expect(p.getByRole("dialog")).not.toContainText(/undefined|NaN/);
});
test("a secret mark decides a tied auto-blast and the reduced layout reports the cause", async ({
  page: p,
}) => {
  await p.addInitScript(() =>
    localStorage.setItem(
      "wi:display",
      JSON.stringify({ Motion: "Reduced", Graphics: "2D" }),
    ),
  );
  await p.goto("/");
  await button(p, "Lyra’s story").click();
  await expect(p.locator(".storyFallback")).toBeVisible();
  await expect(p.locator(".prologue canvas[data-ready]")).toHaveCount(0);
  expect(
    await p
      .locator(".prologue .sceneArt")
      .evaluate((node) => getComputedStyle(node, "::after").visibility),
  ).toBe("hidden");
  await button(p, "Skip intro").click();
  await button(p, "Start practice").click();
  await lastCurse(p, true);
  await expect(p.locator(".recap .loss")).toContainText("Correct prediction");
  await expect(p.locator(".results h2")).toContainText("Elio wins");
  await expect(p.locator(".guardianTotals")).toContainText("0.06 SOL");
  await button(p, "Turn history").click();
  await expect(p.getByRole("dialog")).toContainText("Predictions · Elio C2");
  await expect(p.getByRole("dialog")).toContainText("C2 red, C3 grey");
});
test("first launch, all six restoration effects and all fifteen pairs", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Start practice").click();
  await expect(p.locator(".prologue")).toBeVisible();
  await button(p, "Skip intro").click();
  await expect(p.locator("main")).toHaveAttribute("data-act", "play");
  await expect(p.locator(".cinematic")).toHaveCount(0);
  const samples = await p.evaluate(async () => {
    const mod = "/src/restoration.ts";
    const { compose } = await import(mod);
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 225;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.scale(0.25, 0.25);
    const images = new Set<string>();
    for (let i = 0; i < 6; i++)
      for (let j = i; j < 6; j++) {
        const actors = i === j ? [i] : [i, j];
        compose(ctx, 3.8, actors);
        images.add(canvas.toDataURL());
        compose(ctx, 7.7, actors);
        images.add(canvas.toDataURL());
      }
    return images.size;
  });
  expect(samples).toBe(42);
});

test("a private mark follows C2 and locking never scrolls the 1366px stage", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.addInitScript(() => localStorage.setItem("wi:skip", "1"));
  await p.goto("/");
  await expect(p.locator("main")).toHaveAttribute("data-act", "play");
  await expect(p.locator("main")).toHaveClass(/space/);
  await button(p, "Practice").click();
  await button(p, "Last curse").click();
  await p.getByLabel("Predict red").selectOption("7");
  await expect(p.locator(".myPrediction")).toHaveCount(1);
  await expect(p.locator(".tile").nth(7)).toHaveAccessibleName(
    /Your red prediction/,
  );
  await p.locator(".tile").nth(6).click();
  await button(p, "Lock move").click();
  await p.locator(".tile").nth(12).click();
  await button(p, "Lock smash").click();
  await expect(p.locator(".lastTitle")).toBeVisible();
  const stage = p.locator("main");
  await stage.evaluate((el) => el.scrollTo(140, 80));
  expect(await stage.evaluate((el) => [el.scrollLeft, el.scrollTop])).toEqual([
    0, 0,
  ]);
  await expect(p.locator(".myPrediction")).toHaveCount(0);
  await expect(p.locator(".waveBeat")).toContainText("Correct prediction");
  await expect(p.locator(".guardianSprite")).toHaveCount(1);
  await button(p, "Skip ending").click();
  await expect(p.locator(".results h2")).toContainText("Elio wins");
});
