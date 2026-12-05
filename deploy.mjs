// Production Workers Builds only. Keep OAuth secrets outside the checkout and assets.
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET)
  throw new Error("Both Google OAuth build secrets are required");
const dir = mkdtempSync(join(tmpdir(), "studio-deploy-"));
const file = join(dir, "bindings.json");
try {
  writeFileSync(file, JSON.stringify({ GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET }), {
    flag: "wx", mode: 0o600,
  });
  const result = spawnSync("npx", ["--yes", "wrangler@4.171.0", "deploy", "--secrets-file", file], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  if (existsSync(file)) unlinkSync(file);
  rmdirSync(dir);
}
