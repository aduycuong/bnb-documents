import { Hono } from "hono";
import { z } from "zod";
import { qstashMiddleware } from "@/middleware/qstash";
import { dispatchQstashJobService } from "@/lib/qstash/services/dispatch-qstash-job-service";
import { qstashJobEnvelopeSchema } from "@/lib/qstash/schema";

const callbackBodySchema = qstashJobEnvelopeSchema.or(
  z.object({
    jobName: z.string().min(1, "jobName is required"),
    payload: z.unknown().optional(),
    userId: z.string().optional(),
  }),
);

export const qstashCallbackRouter = new Hono();

qstashCallbackRouter.post("/", qstashMiddleware, async (c) => {
  const json = await c.req.json();
  const envelope = callbackBodySchema.parse(json);

  await dispatchQstashJobService(envelope);

  return c.json({ ok: true });
});
