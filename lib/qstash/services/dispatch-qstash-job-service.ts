import { HTTPException } from "hono/http-exception";
import { qstashJobHandlers } from "../job-config";
import type {
  DispatchQstashJobParams,
  DispatchQstashJobResult,
} from "../types";

export async function dispatchQstashJobService(
  params: DispatchQstashJobParams
): Promise<DispatchQstashJobResult> {
  const handler = qstashJobHandlers[params.jobName];

  if (!handler) {
    throw new HTTPException(
      400,
      { message: `Unknown QStash job: ${params.jobName}` }
    );
  }

  await handler(params.payload, { userId: params.userId });

  return { ok: true };
}

