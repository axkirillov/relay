import { buildDocumentAssets } from "./packages/document/assets.mjs";
import { build } from "esbuild";
import { chmod } from "node:fs/promises";

export async function buildRelay(out, dev) {
  await build({
    entryPoints: ["src/cli.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: `${out}/relay.js`,
    external: ["electron", "node-pty"],
    banner: { js: '#!/usr/bin/env node\nimport { createRequire as createBundleRequire } from "node:module";\nconst require = createBundleRequire(import.meta.url);' },
    minify: !dev,
    logLevel: "info",
  });

  await chmod(`${out}/relay.js`, 0o755);

  await build({
    entryPoints: ["src/shell.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    outfile: `${out}/shell.cjs`,
    external: ["electron"],
    minify: !dev,
    logLevel: "info",
  });

  await buildDocumentAssets(out, dev);
}
