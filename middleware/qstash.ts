import { Receiver } from "@upstash/qstash";
import { createMiddleware } from "hono/factory";

function isQstashSigningConfigured(): boolean {
  return Boolean(
    process.env.QSTASH_CURRENT_SIGNING_KEY?.trim() &&
      process.env.QSTASH_NEXT_SIGNING_KEY?.trim(),
  );
}

let receiver: Receiver | null = null;

function getReceiver(): Receiver {
  if (!receiver) {
    receiver = new Receiver({
      currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!,
      nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY!,
    });
  }
  return receiver;
}

export const qstashMiddleware = createMiddleware(async (c, next) => {
  if (!isQstashSigningConfigured()) {
    return c.json(
      { error: "QStash signing keys are not configured" },
      503,
    );
  }

  const signature = c.req.header("upstash-signature");
  if (!signature) {
    return c.json({ error: "Missing QStash signature" }, 401);
  }

  const body = await c.req.text();

  try {
    const isValid = await getReceiver().verify({
      signature,
      body,
    });

    if (!isValid) {
      return c.json({ error: "Invalid QStash signature" }, 401);
    }
  } catch {
    return c.json({ error: "Invalid QStash signature" }, 401);
  }

  await next();
});
