import { Unkey } from "@unkey/api";
import { createMiddleware } from "hono/factory";

export function createUnkeyMiddleware(rootKey: string) {
  const unkey = new Unkey({ rootKey });

  return createMiddleware(async (c, next) => {
    const authHeader = c.req.header("authorization");
    const apiKey = authHeader?.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : c.req.header("x-api-key");

    if (!apiKey) {
      return c.json({ error: "Missing API key" }, 401);
    }

    try {
      const { data } = await unkey.keys.verifyKey({ key: apiKey });

      if (!data.valid) {
        return c.json({ error: "Invalid API key", code: data.code }, 401);
      }

      c.set("unkey", data);
      await next();
    } catch (error) {
      console.error("Unkey verification failed:", error);
      return c.json({ error: "Could not verify API key" }, 503);
    }
  });
}
