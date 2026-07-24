import { access, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const requiredFiles = [
  "dist/server/index.js",
  "dist/client/manifest.webmanifest",
  "dist/client/sw.js",
  "dist/client/offline.html",
  "dist/client/icons/icon-192.png",
  "dist/client/icons/icon-512.png",
  "dist/client/icons/icon-maskable-512.png",
  "dist/client/icons/apple-touch-icon.png",
  "wrangler.jsonc",
];

await Promise.all(requiredFiles.map((file) => access(file)));

const workerUrl = pathToFileURL(
  new URL("../dist/server/index.js", import.meta.url).pathname,
);
workerUrl.searchParams.set("validation", `${process.pid}-${Date.now()}`);
const worker = await import(workerUrl.href);
if (!worker.default || typeof worker.default.fetch !== "function") {
  throw new Error(
    "dist/server/index.js must export a default Cloudflare Worker with fetch().",
  );
}

const manifest = JSON.parse(
  await readFile("dist/client/manifest.webmanifest", "utf8"),
);
if (
  manifest.name !== "Bali Hub 2026" ||
  manifest.display !== "standalone" ||
  manifest.start_url !== "/"
) {
  throw new Error("The built PWA manifest is incomplete.");
}

const wrangler = await readFile("wrangler.jsonc", "utf8");
for (const binding of ['"DB"', '"BUCKET"']) {
  if (!wrangler.includes(binding)) {
    throw new Error(`Missing Cloudflare binding ${binding}.`);
  }
}

console.log("Cloudflare Worker, PWA assets, D1 and R2 bindings validated.");
