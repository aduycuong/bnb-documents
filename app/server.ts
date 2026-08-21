import { Hono } from "hono";
import { cors } from "hono/cors";
import { createUnkeyMiddleware } from "@/middleware/unkey";
import type { AppVariables } from "@/types/hono";

export function createApp(deps: { unkeyRootKey: string }) {
  const app = new Hono();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type", "x-api-key"],
    }),
  );

  app.get("/health", (c) => c.json({ ok: true }));

  const authed = new Hono<{ Variables: AppVariables }>();
  authed.use("*", createUnkeyMiddleware(deps.unkeyRootKey));

  app.route("/", authed);

  return app;
}
