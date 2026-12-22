import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { relay } from "./relay.ts";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".vtt": "text/vtt; charset=utf-8",
  ".srt": "application/x-subrip",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
// Collect public build files once. Only these exact URL paths can be served.
const files = new Map<string, { path: string; size: number }>();
async function collect(dir: string, prefix: string) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name),
      url = prefix + "/" + entry.name;
    if (entry.isDirectory()) await collect(path, url);
    else if (entry.isFile())
      files.set(url, { path, size: (await stat(path)).size });
  }
}
await collect(dist, "");
if (!files.has("/index.html"))
  throw Error("Build apps/web before starting the server.");
const chat = relay();
const server = createServer(async (request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  const url = request.url?.split("?")[0];
  if (url === "/island-chat") return chat(request, response);
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  if (url === "/healthz") {
    response
      .writeHead(200, {
        "Content-Type": "text/plain",
        "Cache-Control": "no-store",
      })
      .end("ok");
    return;
  }
  if (url === "/pitch") {
    response.writeHead(308, { Location: "/pitch/" }).end();
    return;
  }
  const file = files.get(
    url === "/"
      ? "/index.html"
      : url === "/pitch/"
        ? "/pitch/index.html"
        : (url ?? ""),
  );
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  // Browsers and submission reviewers seek into the film by byte range.
  const video = extname(file.path) === ".mp4";
  let start = 0,
    end = file.size - 1;
  const range =
    video && request.method === "GET" ? request.headers.range : undefined;
  if (video) response.setHeader("Accept-Ranges", "bytes");
  if (range) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (parts?.[1]) {
      start = Number(parts[1]);
      if (parts[2]) end = Math.min(end, Number(parts[2]));
    } else if (parts?.[2]) start = Math.max(0, file.size - Number(parts[2]));
    if (
      !parts ||
      !(parts[1] || parts[2]) ||
      start > end ||
      !Number.isSafeInteger(start)
    ) {
      response
        .writeHead(416, { "Content-Range": "bytes */" + file.size })
        .end();
      return;
    }
    response.setHeader(
      "Content-Range",
      "bytes " + start + "-" + end + "/" + file.size,
    );
  }
  response.writeHead(range ? 206 : 200, {
    "Content-Type": mime[extname(file.path)] ?? "application/octet-stream",
    "Content-Length": end - start + 1,
    "Cache-Control": url?.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "no-cache",
  });
  if (request.method === "HEAD") return response.end();
  try {
    await pipeline(
      createReadStream(file.path, range ? { start, end } : undefined),
      response,
    );
  } catch {
    response.destroy();
  }
});
const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 4173);
server.listen(port, host, () =>
  console.log("Wizard Island listening at http://" + host + ":" + port),
);
