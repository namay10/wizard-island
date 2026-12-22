import { test, expect, type Page } from "@playwright/test";
async function deal(page: Page, seed: number, reduced = true) {
  await page.addInitScript(
    ({ seed, reduced }) => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = <T extends ArrayBufferView | null>(
        bytes: T,
      ): T => {
        if (bytes instanceof Uint8Array && bytes.length === 32) {
          bytes.fill(seed);
          return bytes;
        }
        if (bytes) random(bytes);
        return bytes;
      };
      if (reduced)
        localStorage.setItem(
          "wi:display",
          JSON.stringify({ Motion: "Reduced" }),
        );
    },
    { seed, reduced },
  );
}
async function start(page: Page) {
  await page.addInitScript(() => localStorage.setItem("wi:story", "seen"));
  await page.goto("/");
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.locator("main")).toHaveClass(/space/);
  await expect(page.locator("main")).toHaveAttribute("data-act", "play");
  await expect(page.locator(".tile")).toHaveCount(20);
  await page.waitForTimeout(450);
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function preset(page: Page, name: string) {
  await expect(page.locator(".camera")).toHaveCount(0);
  await button(page, "Settings").click();
  await page
    .getByRole("group", { name: "Board camera" })
    .getByRole("button", { name, exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function centered(page: Page) {
  for (const selector of [".intro", ".roundLabel"]) {
    const offset = await page.locator(selector).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return Math.abs(r.left + r.width / 2 - innerWidth / 2);
    });
    expect(offset).toBeLessThan(1);
  }
}
test("camera controls, keyboard input and private Radar across a flight", async ({
  page,
}) => {
  await deal(page, 0, false);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);
  const tile = page.locator(".tile");
  const grid = page.locator(".gridFrame");
  const before = await grid.getAttribute("data-pose");
  const values = async () =>
    (await grid.getAttribute("data-pose"))!.split(",").map(Number);
  const pos = await tile.nth(12).boundingBox();
  await page.mouse.move(pos!.x + pos!.width / 2, pos!.y + pos!.height / 2);
  await page.mouse.down();
  await page.mouse.move(pos!.x + 196, pos!.y + 53, { steps: 8 });
  await page.mouse.up();
  await expect(grid).not.toHaveAttribute("data-pose", before!);
  await expect(page.locator(".chosen")).toHaveCount(0);
  await page.keyboard.press("r");
  await expect(grid).toHaveAttribute("data-pose", before!);
  await page.mouse.move(720, 450);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(775, 470, { steps: 5 });
  await page.mouse.up({ button: "right" });
  await expect.poll(async () => (await values())[7]).toBeGreaterThan(0.03);
  await preset(page, "Reset camera");
  await expect(grid).toHaveAttribute("data-pose", before!);
  await tile.nth(12).click();
  await expect(tile.nth(12)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("2");
  await expect.poll(async () => (await values())[1]).toBeCloseTo(1.5698, 3);
  const tactical = (await values())[3];
  await page.mouse.wheel(0, 160);
  await expect
    .poll(async () => (await values())[3])
    .toBeCloseTo(tactical * Math.exp(-0.16), 2);
  const custom = await grid.getAttribute("data-pose");
  await tile.nth(6).focus();
  await page.keyboard.press("Enter");
  await expect(tile.nth(6).locator(".marker")).toHaveText("2");
  await expect(button(page, "Raise bid")).toHaveCount(0);
  await expect(page.locator(".creditReadout")).toContainText("2 / 5 credits");
  await expect(page.locator(".pool .seals button")).toHaveCount(3);
  await button(page, "Radar").click();
  await button(page, "Use power").click();
  await tile.nth(19).click();
  await expect(page.locator(".reading")).toContainText("D3–E4");
  await expect(button(page, "Radar")).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".creditReadout")).toContainText("0 / 5 credits");
  await button(page, "Lock in").click();
  await expect(page.locator(".recap")).toContainText("Round 1 complete");
  await expect(page.locator(".recap button")).toHaveCount(0);
  await expect(page.locator(".countdown")).toContainText("Round 2 in");
  await expect(tile.first()).toBeDisabled();
  await expect(page.locator("main")).toHaveAttribute("data-act", "flight");
  await expect(page.locator(".recap .nextRound")).toContainText("Round 2");
  await expect(grid).not.toHaveAttribute("data-pose", custom!);
  await expect(tile.first()).toBeDisabled();
  await page.locator('main[data-act="play"]').waitFor();
  await expect(page.locator(".intro")).toContainText("Round 2");
  await expect(grid).toHaveAttribute("data-pose", custom!);
  await expect(page.locator(".intro b")).toHaveText(/^(30|29)s$/);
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
    for (const [name, a, b] of [
      ["Adventure", (43 * Math.PI) / 180, (48 * Math.PI) / 180],
      ["Tactical", 0, Math.PI / 2 - 0.001],
      ["Cinematic", -0.46, 0.51],
    ] as const) {
      await preset(page, name);
      await page.waitForFunction(
        ({ width, a, b }) => {
          const p = document
            .querySelector<HTMLElement>(".gridFrame")
            ?.dataset.pose?.split(",")
            .map(Number);
          return (
            p &&
            p[5] === width &&
            Math.abs(p[0] - a) < 0.0001 &&
            Math.abs(p[1] - b) < 0.0001
          );
        },
        { width, a, b },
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
          { message: width + " " + name },
        )
        .toEqual([]);
    }
    const clipped = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          "header button,.camera button,.bar button,.member,.chat,.chat form button,footer,.intro,.pool,.pot,.legend",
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
    await centered(page);
    const chat = await page.locator(".chat").boundingBox();
    expect(chat!.height).toBeGreaterThan(height * 0.29);
    const pool = await page.locator(".pool").boundingBox();
    const legend = await page.locator(".legend").boundingBox();
    expect(pool!.y + pool!.height).toBeLessThan(legend!.y);
  }
});
test("floating seals track their slab and reduced motion stops the bob", async ({
  page,
}) => {
  await start(page);
  await page.locator(".tile").nth(12).click();
  const tile = page.locator(".tile").nth(14);
  await tile.click();
  await page.mouse.move(900, 620);
  await preset(page, "Cinematic");
  await page.waitForTimeout(650);
  const sample = async () =>
    tile.evaluate(async (el) => {
      const offsets = [];
      for (let n = 0; n < 20; n++) {
        const marker = el.querySelector(".marker")!;
        const b = marker.getBoundingClientRect();
        if (
          !el.contains(
            document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2),
          )
        )
          throw Error("Seal detached from its button");
        offsets.push(b.y);
        await new Promise((resolve) => setTimeout(resolve, 75));
      }
      return Math.max(...offsets) - Math.min(...offsets);
    });
  expect(await sample()).toBeGreaterThan(3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("main")).toHaveClass(/reduced/);
  await page.waitForTimeout(250);
  expect(await sample()).toBeLessThan(0.1);
  await tile.locator(".marker").evaluate((el) => {
    const rect = el.getBoundingClientRect();
    (
      document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      ) as HTMLElement
    ).click();
  });
  await expect(tile).toHaveAttribute("aria-pressed", "false");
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
  await expect(page.locator(".guide,.camera")).toHaveCount(0);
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
    .locator(".world canvas")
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

for (const [version, match, refund] of [
  [1, "8iutWQPiF6fcyhZHSPQFskJc3fzbFPnrsC2HGjk7AUW7"],
  [2, "9NZp31WVCmQN4QfRWh3wc4mTgNfzsbBzzjrvh7eMrkt7"],
  [3, "Eky5GuUT7mZRd3GQmBw574vnU96tZ3bb8bmTBZioQWAT"],
  [4, "Bhzk8CJZoMAoy85gVxtMEVVZ45GZDjphKVUemNebogvm"],
  [4, "8n5z4SCPnedDC35We7pb8EQure6xC6x3ja4YEd3pnmd3", true],
] as const)
  test(
    refund
      ? "Devnet v4 closed refunds offer a way back to the lobby"
      : "Devnet v" +
          version +
          " replay verifies and skips the practice invitation",
    async ({ page }) => {
      const { readFileSync } = await import("node:fs");

      const fixture = JSON.parse(
        readFileSync("../../tests/fixtures/" + match + ".json", "utf8"),
      );
      const owner =
        version === 4
          ? "73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un"
          : version === 3
            ? "A3k2aBuhVmJTxRY5euwoCWFLFMErRNdfdbWa313AqBzG"
            : version === 1
              ? "66EmNgjmUQfFXUcrygHDKehHVfUpGnQXK4fMk7wveFzF"
              : JSON.parse(
                  readFileSync("../../packages/sdk/src/idl.json", "utf8"),
                ).address;
      await page.route("https://rpc.magicblock.app/**", async (route) => {
        const { method, params, id } = route.request().postDataJSON();
        if (method === "getProgramAccounts") {
          return route.fulfill({ json: { jsonrpc: "2.0", id, result: [] } });
        }
        if (method === "getMultipleAccounts") {
          const v4 = "73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un";
          expect(params[0]).toEqual([
            v4,
            "6L1g9zUr1DaTciygtAZv5V3PMYoTKwpup29jHBenmkSt",
          ]);
          const config = Buffer.alloc(64);
          const idl = JSON.parse(
            readFileSync("../../packages/sdk/src/idl.json", "utf8"),
          );
          Buffer.from(
            idl.accounts.find((a: { name: string }) => a.name === "GameConfig")
              .discriminator,
          ).copy(config);
          config[8] = 4;
          config.writeBigUInt64LE(10000000n, 41);
          return route.fulfill({
            json: {
              jsonrpc: "2.0",
              id,
              result: {
                context: { slot: 1 },
                value: [true, false].map((executable) => ({
                  data: [executable ? "" : config.toString("base64"), "base64"],
                  owner: v4,
                  lamports: 1,
                  executable,
                  rentEpoch: 1,
                })),
              },
            },
          });
        }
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
      await expect(
        page.getByText("Last Curse · v4", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(/Classic · v2|Collapse trial · v3|New match rules/),
      ).toHaveCount(0);
      await expect(page.getByText("Checking Devnet…")).toHaveCount(0);
      await expect(page.locator(".devnet [role=alert]")).toHaveCount(0);
      await button(page, "Watch match").click();
      if (refund) {
        const panel = page.locator(".waiting");
        await expect(panel).toContainText("Refunds complete");
        await expect(panel).toContainText("6 of 6 refunds claimed");
        await expect(button(page, "Copy match link")).toHaveCount(0);
        await button(page, "Back to Devnet").click();
        await expect(page.getByLabel("Spectator match address")).toHaveValue(
          "",
        );
        return;
      }
      await button(page, "Verify replay").click();
      await expect(page.locator(".results")).toContainText("Verified");
      await expect(page.locator(".tile.color1")).toHaveCount(5);
      await expect(page.locator(".tile.color2")).toHaveCount(4);
      if (version === 4) {
        await expect(page.locator(".results")).toContainText(
          "Verified 5 turns · Rules 4",
        );
        await button(page, "Turn history").click();
        const history = page.getByRole("dialog");
        await expect(history).toContainText("Excalibur (rune 2)");
        await expect(history).toContainText("retreated · B4 → C4");
      }
      if (version === 3) {
        await button(page, "Turn history").click();
        const history = page.getByRole("dialog");
        await expect(history).toContainText("Red wave 1 from B4");
        await expect(history).toContainText("Red wave 2 from D4");
      }
    },
  );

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
  await deal(page, 48);
  await start(page);
  const tile = page.locator(".tile");
  await button(page, "Sacrificial Stone").click();
  await button(page, "Use power").click();
  for (const t of [6, 7, 8]) await tile.nth(t).click();
  for (const i of [12, 6, 14]) await tile.nth(i).click();
  await button(page, "Lock in").click();
  await expect(page.locator(".recap")).toContainText("Round 1 complete");
  await expect(page.locator(".recap button")).toHaveCount(0);
  await expect(page.locator(".countdown")).toContainText("Round 2 in");
  await expect(tile.first()).toBeDisabled();
  await expect(page.locator(".intro")).toContainText("Round 2");
  await expect(page.locator("main")).toHaveAttribute("data-act", "play");
  await expect(page.locator(".spent")).toHaveCount(6);
  await expect(page.locator(".creditReadout")).toContainText("1 / 5 credits");
  await expect(page.locator(".pool")).toContainText("Need 2 credits");
  await expect(page.locator('.seals [aria-disabled="true"]')).toHaveCount(3);
  const ghost = page.locator(".member[data-seat='2']");
  await expect(ghost).toContainText("Spectating");
  await expect(ghost.locator(".living")).toHaveAttribute("data-state", "ghost");
  await button(page, "Void Comet at Sage").click();
  await expect(page.locator(".castCaption")).toContainText("Sage");
  await expect(page.locator(".intro b")).toHaveText(/^(30|29)s$/);
  await button(page, "Turn history").click();
  await expect(page.getByRole("dialog")).toContainText(
    "Sage · Landed on red at B2",
  );
  await page.keyboard.press("Escape");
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
  const still = async (name: string) => {
    if (process.env.WI_STILLS)
      await page.screenshot({
        path: process.env.WI_STILLS + "/after-" + name + ".jpg",
        quality: 90,
      });
  };
  await expect(page.locator("main")).toHaveAttribute("data-step", "8");
  await expect(tile.nth(1)).toBeDisabled();
  await expect(tile.nth(12)).toBeEnabled();
  await still("move");
  await button(page, "Clues & rules").click();
  await expect(page.getByRole("dialog")).toContainText("The owl discarded");
  await page.keyboard.press("Escape");
  await tile.nth(12).click();
  await still("edge");
  await button(page, "Lock move").click();
  await expect(page.locator("main")).toHaveAttribute("data-step", "9");
  await expect(page.locator(".spent.legal")).toHaveCount(0);
  await button(page, "Hold · 1 credit").click();
  await expect(button(page, "Lock hold")).toBeEnabled();
  await still("hold");
  await button(page, "Clear").click();
  await tile.nth(14).click();
  await expect(page.locator(".forecast")).toContainText("Ember is closest");
  await still("attack");
  await button(page, "Lock smash").click();
  await expect(page.locator(".recap .loss").first()).toContainText(
    "Red wave 1 from E3",
  );
  await still("wave");
  await expect(page.locator(".results h2")).toHaveText("Elio wins");
  await expect(page.locator(".victoryPose")).toBeVisible();
  await expect(page.locator(".roundLabel")).toHaveText("Victory");
  await expect(page.locator(".winnerTile")).toHaveCount(1);
  await expect(page.locator(".tile .marker:visible")).toHaveCount(20);
  await expect(page.locator(".occupants")).toHaveCount(0);
  await expect(page.locator(".castCaption")).toHaveCount(0);
  await centered(page);
  if (process.env.WI_STILLS)
    await page.screenshot({
      path: process.env.WI_STILLS + "/victory.jpg",
      quality: 90,
    });
  await expect(page.locator(".member .spirit")).toHaveCount(5);
  await expect(page.locator(".tile.color1")).toHaveCount(5);
  await button(page, "Rematch").click();
  await expect(page.locator(".creditReadout")).toContainText("2 / 5 credits");
  await expect(page.locator(".spent")).toHaveCount(0);
  await expect(page.locator(".intro")).toContainText("Round 1");
});

test("Excalibur tie, rune reveal and independent credit balance", async ({
  page,
}) => {
  await deal(page, 3);
  await start(page);
  const tile = page.locator(".tile");
  await button(page, "Stone Whisperer").click();
  await button(page, "Use power").click();
  await tile.nth(6).click();
  await tile.nth(7).click();
  await button(page, "Lock in").click();
  await expect(page.locator(".duelPanel")).toContainText("C2 is contested");
  if (process.env.WI_STILLS)
    await page.screenshot({
      path: process.env.WI_STILLS + "/decision.jpg",
      quality: 94,
    });
  await page.keyboard.press("e");
  await expect(page.locator(".bladeCard")).toHaveCount(5);
  await expect(page.locator(".bladeCard:disabled")).toHaveCount(0);
  if (process.env.WI_STILLS)
    await page.screenshot({
      path: process.env.WI_STILLS + "/swords.jpg",
      quality: 94,
    });
  await button(page, "Excalibur, power 5").click();
  await expect(page.locator(".duelPanel")).toContainText("Highest swords tied");
  await expect(page.locator(".runeDraw")).toHaveCount(2);
  await expect(page.locator(".duelPanel")).toContainText("You win C2");
  await expect(page.locator(".recap")).toBeVisible();
  await expect(page.locator(".intro")).toContainText("Round 2");
  await expect(page.locator(".creditReadout")).toContainText("1 / 5 credits");
  await expect(page.locator(".member.me .memberInfo")).not.toHaveAttribute(
    "title",
    /Excalibur/,
  );
  await button(page, "Turn history").click();
  await expect(
    page.locator(".logEntry").filter({ hasText: "Elio won" }),
  ).toContainText("Excalibur (rune 2)");
  await page.keyboard.press("Escape");
  await page.locator(".member.me").click();
  await expect(page.locator(".hand")).toHaveCount(6);
  await expect(page.locator(".hand").first().locator(".used")).toHaveText("5");
  await page.keyboard.press("Escape");
  await tile.nth(11).click();
  await button(page, "Lock in").click();
  await expect(page.locator(".choice")).toBeVisible();
  await page.keyboard.press("e");
  await expect(button(page, "Excalibur, power 5, used")).toBeDisabled();
  await page.keyboard.press("5");
  await expect(page.locator(".draw")).toBeVisible();
  await page.keyboard.press("4");
  await expect(page.locator(".verdict")).toBeVisible();
});

test("everyone retreats, reserved tiles stay locked and second collision forces a duel", async ({
  page,
}) => {
  await deal(page, 17);
  await page.setViewportSize({ width: 1280, height: 720 });
  await start(page);
  const tile = page.locator(".tile");
  await tile.nth(13).click();
  await tile.nth(17).click();
  await tile.nth(8).click();
  await button(page, "Lock in").click();
  await page.getByRole("button", { name: /Retreat.*Pick a new tile/ }).click();
  await expect(page.locator(".repick")).toContainText("Everyone retreated");
  await expect(tile.nth(13)).toBeDisabled();
  await expect(tile.nth(17)).toBeDisabled();
  await expect(page.locator(".repick")).toContainText("Auto D2");
  await tile.nth(8).click();
  await expect(page.locator(".duelPanel")).toContainText("Choose your sword");
  await page.keyboard.press("5");
  await expect(page.locator(".verdict")).toBeVisible();
  await expect(page.locator(".recap")).toBeVisible();
});

test("a three-way duel times out to the weakest sword and respects ranked backups", async ({
  page,
}) => {
  await deal(page, 5);
  await start(page);
  await page.locator(".tile").nth(9).click();
  await page.locator(".tile").nth(6).click();
  await button(page, "Lock in").click();
  await expect(page.locator(".opponents .face")).toHaveCount(3);
  await page.keyboard.press("e");
  await expect(page.locator(".draw .bladeCard")).toHaveCount(5);
  await expect(page.locator(".turned")).toHaveCount(3);
  await expect(page.locator(".turned").first()).toContainText("Shadow Dagger");
  await expect(page.locator(".verdict p")).toContainText("Your backup is B2");
});

test("decision timeout retreats and repick timeout takes a legal backup", async ({
  page,
}) => {
  await deal(page, 3);
  await page.addInitScript(() =>
    localStorage.setItem(
      "wi:display",
      JSON.stringify({ Graphics: "2D", Motion: "Reduced" }),
    ),
  );
  await page.goto("/");
  await button(page, "Start practice").click();
  await page.locator(".tile").nth(4).click();
  await page.locator(".tile").nth(10).click();
  await button(page, "Lock in").click();
  await expect(page.locator(".repick")).toContainText("Auto A3");
  await expect(page.locator(".verdict")).toContainText("You moved to A3");
  await expect(page.locator(".recap")).toContainText("You landed on A3");
});
