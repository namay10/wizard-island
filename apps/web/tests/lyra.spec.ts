import { expect, test } from "@playwright/test";
import * as T from "three";
import { createLyra } from "../src/lyra.ts";

test("all four Lyra poses have a sculpted face and an articulated fingertip light", () => {
  const atlas = new T.Texture();
  for (const pose of [0, 1, 2, 3]) {
    const rig = createLyra(atlas, pose);
    try {
      const face = rig.model.getObjectByName("Face") as T.Mesh;
      rig.model.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(face);
      expect(box.getSize(new T.Vector3()).z).toBeGreaterThan(0.25);
      const uv = face.geometry.getAttribute("uv");
      for (let k = 0; k < uv.count; k++) {
        if (
          Math.floor(uv.getX(k) * 2) + 2 * Math.floor((1 - uv.getY(k)) * 2) !==
          pose
        )
          throw Error("Face sampled a neighbouring expression");
      }
      const star = rig.model.getObjectByName("Starlight")!;
      const finger = rig.model.getObjectByName("Index")!;
      expect(star.parent).toBe(finger);
      const local = star.position.clone();
      const before = star.getWorldPosition(new T.Vector3());
      const now = performance.now() / 1000;
      for (let i = 1; i <= 6; i++) rig.advance(now + i / 10, true, -0.9);
      expect(star.position.equals(local)).toBeTruthy();
      expect(
        star.getWorldPosition(new T.Vector3()).distanceTo(before),
      ).toBeGreaterThan(0.001);
    } finally {
      rig.dispose();
    }
  }
  atlas.dispose();
});

test("the guide stays interactive through Radar and reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = <T extends ArrayBufferView | null>(
      bytes: T,
    ): T => {
      if (bytes instanceof Uint8Array && bytes.length === 32) bytes.fill(0);
      else if (bytes) random(bytes);
      return bytes;
    };
    localStorage.setItem(
      "wi:display",
      JSON.stringify({ Cinematics: "Off", Motion: "Full" }),
    );
    localStorage.setItem("wi:skip", "1");
  });
  await page.goto("/");
  const lyra = page.getByRole("button", { name: "Ask Lyra how to play" });
  await expect(lyra.locator(".expression0 .actor[data-ready]")).toBeVisible();
  await page.getByRole("button", { name: "Radar", exact: true }).click();
  await page.getByRole("button", { name: "Use power", exact: true }).click();
  await expect(lyra.locator(".expression3 .actor[data-ready]")).toBeVisible();
  await lyra.click();
  await expect(page.getByRole("dialog", { name: "rules" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Motion", { exact: true }).selectOption("Reduced");
  await page.keyboard.press("Escape");
  await expect(lyra.locator("canvas")).toHaveCount(0);
  await expect(lyra.locator(".lyra")).toHaveCSS(
    "background-image",
    /characters\/lyra-moon.webp/,
  );
  await expect(page.locator(".chosen")).toHaveCount(0);
});
