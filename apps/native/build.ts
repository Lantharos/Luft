import { tailwind } from "@lantharos/adler/tailwind";
import { colors } from "@luft/porcelain/colors";
import { symbols } from "../../packages/symbols/src/adler.ts";

const [outdir, ...apps] = process.argv.slice(2);
const result = await Bun.build({
  entrypoints: apps.map((app) => `src/${app}.ts`),
  outdir,
  target: "browser",
  format: "iife",
  minify: true,
  tsconfig: "./tsconfig.json",
  jsx: { development: false, runtime: "automatic", importSource: "@lantharos/adler" },
  define: { mochi: JSON.stringify(await symbols(`${import.meta.dir}/target`)) },
  plugins: [tailwind({ colors })],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
