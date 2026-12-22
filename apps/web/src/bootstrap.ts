import { Buffer } from "buffer";
Object.assign(globalThis, { Buffer });
import("./Game.tsx").catch((e) => {
  console.error(e);
  document.getElementById("root")!.textContent =
    "Could not load LastCurse. Reload to try again.";
});
