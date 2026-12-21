import { test, expect, type Page } from "@playwright/test";
import { attacks } from "../src/socialProtocol.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function open(page: Page, reduced = false) {
  await page.addInitScript((reduced) => {
    localStorage.setItem(
      "wi:display",
      JSON.stringify({
        Cinematics: "Off",
        Motion: reduced ? "Reduced" : "Full",
      }),
    );
    localStorage.setItem("wi:skip", "1");
  }, reduced);
  await page.goto("/");
  await expect(page.locator(".chat")).toBeVisible();
  await expect(page.locator(".member")).toHaveCount(6);
}

test("live portraits respond and return the correct spell without changing the turn", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await expect(page.locator(".actor[data-ready]")).toHaveCount(7);
  const target = button(page, "Void Comet at Ember");
  await target.click();
  await expect(page.locator(".castTrail")).toHaveAttribute(
    "data-effect",
    "Void Comet",
  );
  await expect(target).toBeDisabled();
  await expect(target.locator(".living")).toHaveAttribute(
    "data-state",
    "challenged",
  );
  await expect(page.locator(".castTrail")).toHaveAttribute(
    "data-effect",
    "Fireball",
  );
  await expect(page.locator(".member.me .living")).toHaveAttribute(
    "data-state",
    "challenged",
  );
  await expect(page.locator(".chosen")).toHaveCount(0);
  await expect(page.locator(".creditReadout")).toContainText("2 / 5 credits");
  await expect(page.locator(".intro b")).toHaveText("30s");
  await expect(target).toBeEnabled();
  await button(page, "Ember").click();
  await expect(page.getByRole("dialog")).toHaveAttribute(
    "aria-label",
    "roster",
  );
  expect(errors).toEqual([]);
});

test("chat supports literal text, shortcuts, bubble replies, mute and opting out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, true);
  await expect(page.locator(".actor")).toHaveCount(0);
  const pose = await page.locator(".gridFrame").getAttribute("data-pose");
  const input = page.getByRole("textbox", { name: "Message" });
  await input.pressSequentially("123r <img src=x>");
  await input.press("Enter");
  await expect(page.getByRole("log")).toContainText("123r <img src=x>");
  await expect(page.locator(".messages img")).toHaveCount(0);
  await expect(page.locator(".gridFrame")).toHaveAttribute("data-pose", pose!);
  await button(page, "Collapse chat").click();
  await expect(page.locator(".member[data-seat='1'] .playerBubble")).toHaveText(
    "✨",
  );
  await expect(page.locator(".chatToggle b")).toHaveText("1");
  await button(page, "Open chat").click();
  await button(page, "Mute players").click();
  const rowan = page
    .locator(".chatMenu.mute")
    .getByRole("button", { name: "Rowan" });
  await rowan.click();
  await expect(rowan).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("log")).not.toContainText("Rowan");
  await button(page, "Close chat options").click();
  await button(page, "Quick messages").click();
  await button(page, "You dare challenge me?").click();
  await expect(page.getByRole("log")).toContainText("You dare challenge me?");
  await button(page, "All reactions").click();
  await button(page, "😂").click();
  await expect(page.locator(".member.me .playerBubble")).toHaveText("😂");
  await button(page, "Void Comet at Opal").click();
  await expect(page.locator(".castCaption")).toContainText("Void Comet");
  await expect(page.locator(".castTrail")).toHaveCount(0);
  await button(page, "Settings").click();
  await page.getByLabel("Interactions", { exact: true }).selectOption("Off");
  await page.keyboard.press("Escape");
  await expect(page.locator(".chat,.castCaption,.castHint")).toHaveCount(0);
  await expect(button(page, "Opal portrait")).toBeEnabled();
});

test("wizard preview only applies to a new match, each wizard has one attack", async ({
  page,
}) => {
  await open(page, true);
  await button(page, "Practice").click();
  const chooser = page.locator(".avatars button");
  for (const [i, attack] of attacks.entries()) {
    await chooser.nth(i).click();
    await expect(page.locator(".identityDetail")).toContainText(attack);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(".member.me")).toContainText("Elio");
  await button(page, "Practice").click();
  await chooser.nth(5).click();
  await button(page, "Start new practice").click();
  await expect(page.locator(".member.me")).toContainText("Ember");
  await expect(page.getByRole("button", { name: /^Fireball at / })).toHaveCount(
    5,
  );
  await expect(page.locator(".member.me .castHint")).toHaveCount(0);
});

test("the game server mounts the chat relay and requires a session", async ({
  request,
}) => {
  const reply = await request.post("/island-chat", { data: { op: "poll" } });
  expect(reply.status()).toBe(401);
  expect(await reply.json()).toEqual({ error: "Rejoin match chat." });
});
