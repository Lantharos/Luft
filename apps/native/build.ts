import { rows } from "../system/settings/rows";
import { Catalog } from "../../packages/i18n/src/core";
import { tailwind } from "@lantharos/adler/tailwind";
import { colors } from "@luft/porcelain/colors";
import { symbols } from "../../packages/symbols/src/adler.ts";

const [outdir, ...apps] = process.argv.slice(2);
async function searchRows() {
  const source = await Promise.all(
    Array.from(new Bun.Glob("*.ftl").scanSync({ cwd: "../system/settings/locales/en", absolute: true }), (file) =>
      Bun.file(file).text(),
    ),
  );
  const english = new Catalog("en", source.join("\n"));
  const extra = {
    colors: ["appearance-accent", "appearance-schedule", "appearance-corners", "appearance-pure-black"],
    icons: ["appearance-theme-apps"],
    lock: ["lock-clock", "lock-widgets", "lock-layout", "lock-color", "lock-show-notifications"],
    taskbar: ["taskbar-look", "taskbar-size", "taskbar-shape"],
  };
  const appearance = Object.entries(extra).flatMap(([page, keys]) =>
    keys.map((key) => ({ page, title: "settings-" + key })),
  );
  return [...rows(), ...appearance].map(({ page, title }) => ({ page, title, english: english.format(title) }));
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
    mochi: JSON.stringify(await symbols(`${import.meta.dir}/target`)),
  },
  plugins: [tailwind({ colors })],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
