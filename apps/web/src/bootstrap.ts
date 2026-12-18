import { Buffer } from "buffer";
Object.assign(globalThis, { Buffer });
import("./Game.tsx").catch((e) => {
  console.error(e);
  document.getElementById("root")!.textContent =
    "Could not load Wizard Island. Reload to try again.";
});
