import { defineConfig } from "vite";
export default defineConfig({
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    global: "globalThis",
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1700 },
  server: { fs: { allow: ["../.."] } },
  resolve: { dedupe: ["react", "react-dom", "@solana/web3.js", "buffer"] },
});
