import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export default function globalSetup() {
  const root = fileURLToPath(new URL("../../..", import.meta.url));
  execFileSync("sh", ["scripts/dev-api.sh", "preparar-e2e"], { cwd: root, stdio: "inherit" });
}
