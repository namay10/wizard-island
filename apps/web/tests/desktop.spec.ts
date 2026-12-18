import { test, expect, type Page } from "@playwright/test";
async function start(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.locator("main")).toHaveClass(/space/);
  await page.keyboard.press("r");
  await expect(page.locator(".tile")).toHaveCount(20);
  await page.waitForTimeout(450);
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("landing, orbit, keyboard input and private Radar", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);
  const tile = page.locator(".tile");
  const pos = await tile.nth(12).boundingBox();
  await page.mouse.move(pos!.x + 22, pos!.y + 30);
  await page.mouse.down();
  await page.mouse.move(pos!.x + 196, pos!.y + 53, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".chosen")).toHaveCount(0);
  await tile.nth(12).click();
  await expect(tile.nth(12)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("2");
  await tile.nth(6).focus();
  await page.keyboard.press("Enter");
  await expect(tile.nth(6).locator(".marker")).toHaveText("2");
  await button(page, "Raise bid").click();
  await page.locator(".spell").click();
  await tile.nth(19).click();
  await expect(page.locator(".clue")).toContainText("D3–E4");
  await expect(page.locator(".spell")).toBeDisabled();
  await button(page, "Lock in").click();
  await expect(page.locator(".intro")).toContainText("Round 2");
  await expect(page.locator(".chosen")).toHaveCount(0);
  await expect(page.locator(".clue")).toContainText("D3–E4");
  expect(errors).toEqual([]);
});
test("controls and all 20 tile centres are reachable across desktop sizes", async ({
  page,
}) => {
  await start(page);
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1536, 864],
    [1920, 1080],
    [2560, 1440],
    [3440, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    for (const mode of ["1", "2", "3"]) {
      await page.keyboard.press(mode);
      await page.waitForFunction(
        ({ mode, width }) => {
          const pose = document
            .querySelector<HTMLElement>(".gridFrame")
            ?.dataset.pose?.split(",")
            .map(Number);
          return (
            pose &&
            pose[5] === width &&
            Math.abs(pose[1] - [0, 0.8, 1.57, 0.46][Number(mode)]) < 0.002
          );
        },
        { mode, width },
        { timeout: 5000 },
      );
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const covered: string[] = [];
              for (const el of document.querySelectorAll(".tile")) {
                const b = el.getBoundingClientRect();
                if (
                  !el.contains(
                    document.elementFromPoint(
                      b.x + b.width / 2,
                      b.y + b.height / 2,
                    ),
                  )
                )
                  covered.push(el.getAttribute("aria-label")!);
              }
              return covered;
            }),
          { message: width + " camera " + mode },
        )
        .toEqual([]);
    }
    const clipped = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          "header button,.bar button,.camera button,.member,footer,.intro,.pool,.pot,.legend",
        ),
      )
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.left < 0 ||
            r.right > innerWidth + 1 ||
            r.top < 0 ||
            r.bottom > innerHeight + 1
          );
        })
        .map((el) => el.className),
    );
    expect(clipped).toEqual([]);
  }
});
test("settings, dialog keyboard controls, 2D recovery and replay entry", async ({
  page,
}) => {
  await start(page);
  await button(page, "Settings").click();
  await page.getByLabel("Guidance").selectOption("Hidden");
  await page.getByLabel("Motion", { exact: true }).selectOption("Reduced");
  await page.getByLabel("Graphics").selectOption("2D");
  await page.keyboard.press("Escape");
  await expect(page.locator(".guide")).toHaveCount(0);
  await expect(page.locator("main")).toHaveClass(/flat.*reduced/);
  await page.locator(".tile").first().click();
  await button(page, "Settings").click();
  await page.getByLabel("Graphics").selectOption("Low");
  await page.keyboard.press("Escape");
  await expect(page.locator("main")).toHaveClass(/space/);
  await expect(page.locator(".tile").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Devnet").click();
  await expect(button(page, "View a completed match")).toBeVisible();
  await expect(button(page, "Connect Phantom")).toBeVisible();
});
test("WebGL context loss keeps the current choices", async ({ page }) => {
  await start(page);
  await page.locator(".tile").nth(11).click();
  await page
    .locator("canvas")
    .evaluate((el) =>
      el.dispatchEvent(new Event("webglcontextlost", { cancelable: true })),
    );
  await expect(page.locator("main")).toHaveClass(/flat/);
  await expect(page.locator(".tile").nth(11)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(button(page, "Lock in")).toBeEnabled();
});

test("replay uses the existing Devnet verifier and skips the practice invitation", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const match = "8iutWQPiF6fcyhZHSPQFskJc3fzbFPnrsC2HGjk7AUW7";
  const fixture = JSON.parse(
    readFileSync("../../tests/fixtures/" + match + ".json", "utf8"),
  );
  const owner = JSON.parse(
    readFileSync("../../packages/sdk/src/idl.json", "utf8"),
  ).address;
  await page.route("https://rpc.magicblock.app/**", async (route) => {
    const { method, params, id } = route.request().postDataJSON();
    expect(method).toBe("getAccountInfo");
    const data = params[0] === match ? fixture.vault : fixture.arena;
    await route.fulfill({
      json: {
        jsonrpc: "2.0",
        id,
        result: {
          context: { slot: 1 },
          value: {
            data: [data, "base64"],
            owner,
            lamports: 1,
            executable: false,
            rentEpoch: 1,
          },
        },
      },
    });
  });
  await page.goto("/#" + match);
  await button(page, "Watch match").click();
  await button(page, "Verify replay").click();
  await expect(page.locator(".results")).toContainText("Verified");
  await expect(page.locator(".tile.color1")).toHaveCount(5);
  await expect(page.locator(".tile.color2")).toHaveCount(4);
});

test("practice deals remain private before any turns resolve", async ({
  page,
}) => {
  await start(page);
  await expect(
    page.locator(".tile.color1,.tile.color2,.occupants"),
  ).toHaveCount(0);
  await page.locator(".tile").nth(11).click();
  await page.locator(".tile").nth(15).click();
  await button(page, "Settings").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".chosen")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".chosen")).toHaveCount(0);
});

test("five-turn Practice record reaches collapse, allows hovering over holes and ends in victory", async ({
  page,
}) => {
  // Apply a reproducible deal only inside this wallet-free browser page.
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = <T extends ArrayBufferView | null>(
      bytes: T,
    ): T => {
      if (bytes instanceof Uint8Array && bytes.length === 32) {
        bytes.fill(17);
        return bytes;
      }
      if (bytes) random(bytes);
      return bytes;
    };
    localStorage.setItem("wi:display", JSON.stringify({ Motion: "Reduced" }));
  });
  await start(page);
  const tile = page.locator(".tile");
  await page.locator(".spell").click();
  await tile.nth(6).click();
  for (const i of [12, 6, 14]) await tile.nth(i).click();
  await button(page, "Lock in").click();
  await expect(page.locator(".intro")).toContainText("Round 2");
  await expect(page.locator(".spent")).toHaveCount(6);
  const expire = async () =>
    page.evaluate(() => {
      const clock = Date.now;
      Date.now = () => clock() + 31000;
    });
  for (const round of [3, 4, 5]) {
    await expire();
    await expect(page.locator(".intro")).toContainText("Round " + round);
    await expect(page.locator("main")).not.toHaveClass(/revealing/);
  }
  await expect(page.locator(".intro")).toContainText("Collapse");
  // B1 is a hole with only Hold in range. C1 can reach an intact target.
  await tile.nth(1).click();
  await expect(page.locator(".tile.legal")).toHaveCount(0);
  await expect(page.locator(".instruction")).toContainText("Hold or clear");
  await button(page, "Hold · 1 credit").click();
  await expect(button(page, "Lock hold")).toBeEnabled();
  await button(page, "Clear").click();
  await tile.nth(2).click();
  await expect(page.locator(".spent.legal")).toHaveCount(0);
  await expect(page.locator(".tile.legal").first()).toBeVisible();
  await button(page, "Clear").click();
  await expire();
  await expect(page.locator(".results h2")).toHaveText("Elio wins");
  await expect(page.locator(".tile.color1")).toHaveCount(5);
  await button(page, "Rematch").click();
  await expect(page.locator(".spent")).toHaveCount(0);
  await expect(page.locator(".intro")).toContainText("Round 1");
});
