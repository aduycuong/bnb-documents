import type { Context } from "hono";
import { z } from "zod";
import { formatZodValidationError } from "@/lib/common/format-zod-validation-error";
import { APIError } from "./api-error";
import { toAPIError } from "./to-api-error";
import type { AppVariables } from "@/types/hono";

export type AllowedRoles = ("*" | string)[];

export type CreateApiHandlerOptions = {
  allowedRoles?: AllowedRoles;
};

export function createApiHandler<
  Params = Record<string, never>,
  Body = Record<string, never>,
  QueryParams = Record<string, never>,
  Result = unknown,
>(
  schemas: {
    parameters?: z.ZodSchema<Params>;
    queryParams?: z.ZodSchema<QueryParams>;
    requestBody?: z.ZodSchema<Body>;
  },
  service: (params: Params & Body & QueryParams) => Promise<Result>,
  options: CreateApiHandlerOptions = {},
) {
  return async (c: Context<{ Variables: AppVariables }>): Promise<Response> => {
    try {
      if (options.allowedRoles && options.allowedRoles.length > 0 && !options.allowedRoles.includes("*")) {
        const unkeyData = c.get("unkey");
        const keyRoles = (unkeyData as { roles?: string[] } | undefined)?.roles ?? [];
        const hasRole = options.allowedRoles.some((role) => keyRoles.includes(role));
        if (!hasRole) {
          throw new APIError("ERR_FORBIDDEN", "Insufficient permissions", 403);
        }
      }

      const routeParams = c.req.param() as Record<string, string>;
      const queryParams = c.req.query() as Record<string, string>;

      let body: unknown = null;
      const contentType = c.req.header("content-type") ?? "";
      if (contentType.includes("application/json")) {
        try {
          body = await c.req.json();
        } catch {
          // empty or malformed body — leave as null
        }
      }

      const parsedParams = schemas.parameters
        ? schemas.parameters.parse(routeParams)
        : ({} as Params);
      const parsedBody = schemas.requestBody
        ? schemas.requestBody.parse(body)
        : ({} as Body);
      const parsedQueryParams = schemas.queryParams
        ? schemas.queryParams.parse(queryParams)
        : ({} as QueryParams);

      const allParams = {
        ...parsedParams,
        ...parsedBody,
        ...parsedQueryParams,
      } as Params & Body & QueryParams;

      const result = await service(allParams);
      return c.json(result as Record<string, unknown>);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return c.json(formatZodValidationError(error), 400);
      }
      if (error instanceof APIError) {
        return c.json(
          { error: error.code, message: error.message },
          error.statusCode as 400 | 401 | 403 | 404 | 409 | 500,
        );
      }
      const mappedError = toAPIError(error);
      if (mappedError) {
        return c.json(
          { error: mappedError.code, message: mappedError.message },
          mappedError.statusCode as 400 | 401 | 403 | 404 | 409 | 500,
        );
      }
      console.error(error);
      return c.json({ error: "Internal server error" }, 500);
    }
  };
}
