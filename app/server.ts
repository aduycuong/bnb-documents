import { Hono } from "hono";
import { cors } from "hono/cors";
import { createUnkeyMiddleware } from "@/middleware/unkey";
import { documentsRouter } from "@/app/routes/documents";
import { qstashCallbackRouter } from "@/app/routes/qstash-callback";
import { handleMcpRequest } from "@/app/mcp-server";
import type { AppVariables } from "@/types/hono";

export function createApp(deps: { unkeyRootKey: string }) {
  const app = new Hono();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type", "x-api-key", "mcp-session-id"],
    }),
  );

  app.get("/health", (c) => c.json({ ok: true }));

  app.route("/api/qstash/callback", qstashCallbackRouter);

  const authed = new Hono<{ Variables: AppVariables }>();
  authed.use("*", createUnkeyMiddleware(deps.unkeyRootKey));

  authed.route("/api/documents", documentsRouter);
  authed.all("/mcp", handleMcpRequest);

  app.route("/", authed);

  return app;
}
