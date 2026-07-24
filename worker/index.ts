/** Cloudflare Worker entry point for Bali Hub 2026. */
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  BUCKET: R2Bucket;
  TEAM_LEADER_PIN?: string;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    (globalThis as typeof globalThis & { __ACM_SITE_ENV__?: Env }).__ACM_SITE_ENV__ = env;
    return handler.fetch(request, env, ctx);
  },
};

export default worker;
