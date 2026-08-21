import "dotenv/config";
import { serve } from "@hono/node-server";
import { createApp } from "@/app/server";
import { loadEnv } from "@/config/env";

const env = loadEnv();
const app = createApp({ unkeyRootKey: env.UNKEY_ROOT_KEY });

serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(`bnb-documents API listening on port ${info.port}`);
});
