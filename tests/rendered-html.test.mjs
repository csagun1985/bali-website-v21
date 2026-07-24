import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("renders the standalone PWA metadata", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  const response = await worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  const html = await response.text();
  assert.match(html, /Bali Hub 2026/);
  assert.match(html, /Private link/);
  assert.doesNotMatch(html, /ACM Group GROUP/i);
  assert.doesNotMatch(html, /Sign out/);
  assert.match(html, /<link(?=[^>]*rel=["']manifest["'])(?=[^>]*href=["']\/manifest\.webmanifest["'])[^>]*>/i);
  assert.match(html, /<link(?=[^>]*rel=["']apple-touch-icon["'])(?=[^>]*href=["']\/icons\/apple-touch-icon\.png["'])[^>]*>/i);
  assert.match(html, /<meta(?=[^>]*name=["']apple-mobile-web-app-capable["'])(?=[^>]*content=["']yes["'])[^>]*>/i);
  assert.match(html, /<meta(?=[^>]*name=["']theme-color["'])(?=[^>]*content=["']#fff9f0["'])[^>]*>/i);
});

test("keeps standalone labels and removed copy out of the app source", async () => {
  const source = await readFile("app/trip-hub.tsx", "utf8");
  assert.match(source, /Upload as/);
  assert.match(source, /Posting as/);
  assert.doesNotMatch(source, /Who are you\?/);
  assert.doesNotMatch(source, /Staff only/);
  assert.doesNotMatch(source, /Sign out/);
});
