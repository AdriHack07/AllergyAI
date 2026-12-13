#!/usr/bin/env node
// Zero-dependency static server for the Expo web export (grind.json "start").
// Binds 127.0.0.1 and the PORT the runner supplies. Resolves /log to log.html, then
// dir/index.html, then falls back to +not-found.html or index.html (client-side routes).
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const root = resolve(process.argv[2] ?? "apps/mobile/dist");
const port = Number(process.env.PORT ?? "");
const host = process.env.HOST ?? "127.0.0.1";

if (!Number.isInteger(port) || port <= 0) {
  console.error("serve-static: PORT must be set to a positive integer");
  process.exit(1);
}
if (!existsSync(join(root, "index.html"))) {
  console.error(
    `serve-static: ${root}/index.html not found; run pnpm grind:build first`,
  );
  process.exit(1);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function isFile(p) {
  return existsSync(p) && statSync(p).isFile();
}

export function resolveRequest(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0] ?? "/"));
  const base = join(root, clean);
  if (!base.startsWith(root + sep) && base !== root) return null;
  const candidates = [base, `${base}.html`, join(base, "index.html")];
  for (const c of candidates) if (isFile(c)) return { path: c, status: 200 };
  if (extname(clean)) return null;
  const notFound = join(root, "+not-found.html");
  if (isFile(notFound)) return { path: notFound, status: 404 };
  return { path: join(root, "index.html"), status: 200 };
}

createServer((req, res) => {
  const hit = resolveRequest(req.url ?? "/");
  if (!hit) {
    res.writeHead(404, { "content-type": "text/plain" }).end("not found");
    return;
  }
  res.writeHead(hit.status, {
    "content-type": TYPES[extname(hit.path)] ?? "application/octet-stream",
    "cache-control": "no-store",
  });
  createReadStream(hit.path).pipe(res);
}).listen(port, host, () => {
  console.log(`serve-static: http://${host}:${port} -> ${root}`);
});
