import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { relay } from "./server/relay.ts";
const pitchDeck = new URL(
  "../../docs/devnet-v4/Wizard-Island.pptx",
  import.meta.url,
);

export default defineConfig({
  plugins: [
    {
      name: "wizard-chat",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "pitch/Wizard-Island.pptx",
          source: readFileSync(pitchDeck),
        });
      },
      configureServer(server) {
        server.middlewares.use("/pitch/Wizard-Island.pptx", (_req, res) => {
          res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          );
          res.end(readFileSync(pitchDeck));
        });
        server.middlewares.use("/island-chat", relay());
      },
      configurePreviewServer(server) {
        server.middlewares.use("/island-chat", relay());
      },
    },
  ],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    global: "globalThis",
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1700 },
  server: {
    fs: {
      allow: ["../.."],
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.wallets/**",
        "**/target/**",
        "**/*-keypair.json",
        "**/*.keypair.json",
      ],
    },
  },
  resolve: { dedupe: ["react", "react-dom", "@solana/web3.js", "buffer"] },
});
