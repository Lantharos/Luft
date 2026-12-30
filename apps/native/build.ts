import { collection } from "./collection";
import { point, sample } from "../system/settings/adler/visual/spectrum";
import { rows } from "../system/settings/rows";
import { Catalog } from "../../packages/i18n/src/core";
import { tailwind } from "@lantharos/adler/tailwind";
import { colors } from "@luft/kontur/colors";
import { radii, text } from "@luft/kontur/scale";
import { symbols } from "../../packages/symbols/src/adler.ts";

const [outdir, ...apps] = process.argv.slice(2);
if (apps.includes("settings")) {
  const pixels = new Uint8Array(360 * 180 * 4);
  for (let y = 0; y < 180; y++) {
    for (let x = 0; x < 360; x++) {
      pixels.set([...sample(point(x / 359, y / 179)), 255], (y * 360 + x) * 4);
    }
  }
  await Bun.write(`${outdir}/spectrum.rgba`, pixels);
}

async function searchRows() {
  const source = await Promise.all(
    Array.from(new Bun.Glob("*.ftl").scanSync({ cwd: "../system/settings/locales/en", absolute: true }), (file) =>
      Bun.file(file).text(),
    ),
  );
  source.push(await Bun.file("../../packages/web/settings-pages/locales/en/pages.ftl").text());
  const english = new Catalog("en", source.join("\n"));
  const extra = {
    "network/ethernet": ["page-ethernet"],
    accessibility: ["accessibility-motion"],
    accounts: ["users-name-title", "users-password-change-title"],
    "security/encryption": ["homes-enable", "homes-create"],
    text: ["fonts-all", "appearance-text-size"],
    colors: ["appearance-accent", "appearance-schedule", "appearance-corners", "appearance-pure-black"],
    icons: ["appearance-theme-apps"],
    lock: ["lock-clock", "lock-widgets", "lock-layout", "lock-color", "lock-show-notifications"],
    taskbar: ["taskbar-look", "taskbar-size", "taskbar-shape"],
  };
  const controls = Object.entries(extra).flatMap(([page, keys]) =>
    keys.map((key) => ({ page, title: "settings-" + key })),
  );
  return [...rows(), ...controls].map(({ page, title }) => ({ page, title, english: english.format(title) }));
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
