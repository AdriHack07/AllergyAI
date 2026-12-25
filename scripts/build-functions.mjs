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
};

const pinned = {
  name: "pinned-npm",
  setup(b) {
    b.onResolve({ filter: /^(zod|@supabase\/supabase-js)$/ }, ({ path }) => ({
      path: `npm:${path}@${versions[path]}`,
      external: true,
    }));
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
    plugins: [pinned],
    metafile: true,
  });
  const [bytes] = Object.values(result.metafile.outputs).map((o) => o.bytes);
  console.log(`${name}: ${String(bytes)} bytes`);
}
