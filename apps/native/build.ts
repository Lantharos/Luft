import { kontur } from "@lantharos/kontur/plugin";
import { rows } from "../system/settings/adler/shell/rows";
import { Catalog } from "../../packages/i18n/src/core";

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

const settingsRows = JSON.stringify(await searchRows());
await Promise.all(
  apps.map((app) =>
    Bun.build({
      entrypoints: [`src/${app}.ts`],
      root: "src",
      outdir,
      target: "browser",
      format: "iife",
      minify: true,
      tsconfig: "./tsconfig.json",
      jsx: { development: false, runtime: "automatic", importSource: "@lantharos/adler" },
      define: { settingsRows },
      plugins: [kontur(app === "kontur" ? { icons: "all" } : {})],
    }),
  ),
);
