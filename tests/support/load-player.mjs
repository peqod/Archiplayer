// Bundles the real player store for node: runes compiled by Svelte, Tauri's `invoke`
// answered by `globalThis.__invoke`.
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";
import { compileModule } from "svelte/compiler";

const lib = fileURLToPath(new URL("../../src/lib/", import.meta.url));

export async function loadPlayer() {
  const result = await build({
    stdin: {
      contents: `export { player } from "./player.svelte.ts";
        export { toggleFavourite } from "./library-events.ts";
        export { songQueueFrom } from "./queue-build.ts";`,
      resolveDir: lib,
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    conditions: ["browser", "development"],
    logLevel: "error",
    plugins: [
      {
        name: "archiplayer",
        setup(b) {
          b.onResolve({ filter: /^@tauri-apps\/api\/core$/ }, () => ({
            path: "tauri",
            namespace: "mock",
          }));
          b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
            contents: `export const invoke = (command, args) => globalThis.__invoke(command, args);
              export const convertFileSrc = (path) => "asset://" + path;`,
          }));
          b.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => {
            const source = await readFile(path, "utf8");
            const { code } = await transform(source, { loader: "ts", target: "esnext" });
            return {
              contents: compileModule(code, { generate: "client", filename: path }).js.code,
              resolveDir: lib,
            };
          });
        },
      },
    ],
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}
