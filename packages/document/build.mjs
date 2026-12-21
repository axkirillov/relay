import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import ts from "typescript";

import { buildDocumentAssets } from "./assets.mjs";

const out = "packages/document/dist";
const entry = "packages/document/index.ts";

await build({
  entryPoints: [entry],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: `${out}/index.js`,
  external: ["node-pty"],
  banner: { js: 'import { createRequire as createBundleRequire } from "node:module"; const require = createBundleRequire(import.meta.url);' },
});
const types = ts.transpileDeclaration(await readFile(entry, "utf8"), { fileName: entry });
if (types.diagnostics?.length) throw new Error(types.diagnostics.map(d => d.messageText).join("\n"));
await writeFile(`${out}/index.d.ts`, types.outputText);
await buildDocumentAssets(out, false);
