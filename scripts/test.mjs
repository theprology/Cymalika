import { spawnSync } from "node:child_process";
for (const file of [
  "source/test-engine.mjs",
  "source/test-model-transport.mjs",
  "source/test-context.mjs",
  "source/test-progress.mjs",
  "source/test-markdown.mjs",
  "source/test-advanced.mjs",
  "source/test-toolbox.mjs",
  "source/test-workbench.mjs",
  "source/test-model-catalog.mjs",
  "source/test-mcp.mjs",
  "desktop/test-core.cjs",
  "desktop/test-credential-locations.cjs",
  "desktop/test-browser-loading.cjs",
  "desktop/test-history-store.cjs",
  "desktop/test-remote.cjs",
  "desktop/test-github-mcp.cjs",
  "desktop/test-cap-removal.cjs",
  "desktop/test-migration.cjs",
  "desktop/test-coffee.cjs",
  "desktop/test-model-library.cjs",
  "desktop/test-personal-files.cjs",
  "desktop/test-computer-access.cjs",
  "desktop/test-computer.cjs",
  "desktop/test-password-entry.cjs",
  "desktop/test-secure-prompt.cjs",
  "scripts/test-installers.mjs",
]) {
  const r = spawnSync(process.execPath, [file], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status || 1);
}
