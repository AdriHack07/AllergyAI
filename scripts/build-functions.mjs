// Bundles each edge function that has a main.ts into supabase/functions/dist/<name>/index.js,
// because Deno can't resolve our workspace packages. `pnpm functions:build`, then deploy
// (supabase/README.md). npm packages stay imports, pinned to the versions we test with.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const functions = `${root}supabase/functions`;
const read = (path) => JSON.parse(readFileSync(root + path, "utf8"));
const versions = {
  "@supabase/supabase-js":
    read("package.json").devDependencies["@supabase/supabase-js"],
  zod: read("packages/core/package.json").dependencies.zod,
  "@anthropic-ai/sdk": read("packages/llm/package.json").dependencies[
    "@anthropic-ai/sdk"
  ],
};

const pinned = {
  name: "pinned-npm",
  setup(b) {
    b.onResolve(
      { filter: /^(zod|@supabase\/supabase-js|@anthropic-ai\/sdk(\/.*)?)$/ },
      ({ path }) => {
        const [, name, sub = ""] = /^(@[^/]+\/[^/]+|[^/]+)(\/.*)?$/.exec(path);
        return { path: `npm:${name}@${versions[name]}${sub}`, external: true };
      },
    );
  },
};

// packages/llm reads its prompt files from disk, which a deployed function doesn't have:
// the bundle carries their text instead. Its test mock's reads are dropped with them.
const prompts = {
  name: "inline-prompts",
  setup(b) {
    b.onResolve({ filter: /^node:fs$/ }, ({ path, importer }) =>
      /packages\/llm\/src\/(prompt|mock)\.ts$/.test(importer)
        ? { path, namespace: "prompts" }
        : { path, external: true },
    );
    b.onLoad({ filter: /.*/, namespace: "prompts" }, () => {
      const dir = `${root}packages/llm/prompts`;
      const files = Object.fromEntries(
        readdirSync(dir, { recursive: true })
          .filter((name) => name.endsWith(".md"))
          .map((name) => [name, readFileSync(`${dir}/${name}`, "utf8")]),
      );
      return {
        contents: `const files = ${JSON.stringify(files)};
export const readFileSync = (url) => {
  const text = files[String(url).split("/").slice(-2).join("/")];
  if (text === undefined) throw new Error("prompt file not bundled");
  return text;
};
export const readdirSync = () => [];`,
      };
    });
  },
};

for (const name of readdirSync(functions)) {
  if (!existsSync(`${functions}/${name}/main.ts`)) continue;
  const result = await build({
    entryPoints: [`${functions}/${name}/main.ts`],
    outfile: `${functions}/dist/${name}/index.js`,
    bundle: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    target: "es2023",
    minifySyntax: true,
    minifyWhitespace: true,
    plugins: [pinned, prompts],
    metafile: true,
  });
  const [bytes] = Object.values(result.metafile.outputs).map((o) => o.bytes);
  console.log(`${name}: ${String(bytes)} bytes`);
}
