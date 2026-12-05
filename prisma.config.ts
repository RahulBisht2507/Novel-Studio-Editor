import path from "node:path";
import { defineConfig } from "prisma/config";

try {
  process.loadEnvFile?.();
} catch {
  // .env is optional (e.g. when env vars are injected by the host)
}

export default defineConfig({
  schema: path.join("prisma", "schema"),
});
