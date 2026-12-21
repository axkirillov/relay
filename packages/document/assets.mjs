import { build } from "esbuild";

export async function buildDocumentAssets(out, dev) {
  await build({
    entryPoints: ["src/queue-worker.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: `${out}/queue-worker.js`,
    minify: !dev,
    logLevel: "info",
  });

  await build({
    entryPoints: ["ui/src/main.ts"],
    bundle: true,
    format: "iife",
    target: "es2022",
    outfile: `${out}/assets/relay.js`,
    minify: !dev,
    sourcemap: dev,
    logLevel: "info",
  });

  await build({
    entryPoints: ["ui/src/mermaid.ts"],
    bundle: true,
    format: "iife",
    target: "es2022",
    outfile: `${out}/assets/mermaid.js`,
    minify: !dev,
    logLevel: "info",
    plugins: [
      {
        name: "no-elk",
        setup(b) {
          b.onResolve({ filter: /^elkjs\/lib\/elk\.bundled\.js$/ }, () => ({ path: "elk", namespace: "no-elk" }));
          b.onLoad({ filter: /.*/, namespace: "no-elk" }, () => ({ contents: "export default class ELK {}" }));
        },
      },
    ],
  });
}
