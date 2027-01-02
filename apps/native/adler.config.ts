import { defineConfig } from "@lantharos/adler/config";
import { kontur } from "@lantharos/kontur/plugin";
import { Catalog } from "../../packages/i18n/src/core";
import { rows } from "../system/settings/adler/shell/rows";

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

export default defineConfig({ plugins: [kontur()], define: { settingsRows: await searchRows() } });
