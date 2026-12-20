import { defineConfig } from "vite";
import { relay } from "./server/relay.ts";
export default defineConfig({
  plugins: [
    {
      name: "wizard-chat",
      configureServer(server) {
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
  server: { fs: { allow: ["../.."] } },
  resolve: { dedupe: ["react", "react-dom", "@solana/web3.js", "buffer"] },
});
