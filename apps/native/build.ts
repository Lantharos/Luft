import { collection } from "./collection";
import { rows } from "../system/settings/adler/shell/rows";
import { Catalog } from "../../packages/i18n/src/core";
import { tailwind } from "@lantharos/adler/tailwind";
import { colors } from "@luft/kontur/colors";
import { radii, text } from "@luft/kontur/scale";
import { symbols } from "../../packages/symbols/src/adler.ts";

const [outdir, ...apps] = process.argv.slice(2);
async function searchRows() {
  const source = await Promise.all(
    Array.from(new Bun.Glob("*.ftl").scanSync({ cwd: "../system/settings/locales/en", absolute: true }), (file) =>
      Bun.file(file).text(),
    ),
  );
  source.push(await Bun.file("../../packages/web/settings-pages/locales/en/pages.ftl").text());
  const english = new Catalog("en", source.join("\n"));
  return (await rows()).map((row) => ({ ...row, english: english.format(row.title) }));
}

const result = await Bun.build({
  entrypoints: apps.map((app) => `src/${app}.ts`),
  outdir,
  target: "browser",
  format: "iife",
  minify: true,
  tsconfig: "./tsconfig.json",
  jsx: { development: false, runtime: "automatic", importSource: "@lantharos/adler" },
  define: {
    settingsRows: JSON.stringify(await searchRows()),
    mochi: JSON.stringify(await symbols()),
    schelfCollection: JSON.stringify(await collection(outdir)),
  },
  plugins: [tailwind({ colors, text, radii })],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
