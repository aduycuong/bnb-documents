import { Hono } from "hono";
import { z } from "zod";
import { createApiHandler } from "@/lib/exposers/create-api-handler";
import { createDocument } from "@/lib/documents/services/create-document";
import { updateDocument } from "@/lib/documents/services/update-document";
import { deleteDocument } from "@/lib/documents/services/delete-document";
import { createDocumentBodySchema, updateDocumentBodySchema } from "@/lib/documents/schema";
import type { AppVariables } from "@/types/hono";

const documentIdSchema = z.object({ id: z.string().uuid() });

export const documentsRouter = new Hono<{ Variables: AppVariables }>();

documentsRouter.post(
  "/",
  createApiHandler({ requestBody: createDocumentBodySchema }, createDocument),
);

documentsRouter.patch(
  "/:id",
  createApiHandler(
    { parameters: documentIdSchema, requestBody: updateDocumentBodySchema },
    updateDocument,
  ),
);

documentsRouter.delete(
  "/:id",
  createApiHandler({ parameters: documentIdSchema }, deleteDocument),
);
