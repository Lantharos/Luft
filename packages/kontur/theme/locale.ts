import { feed, setAppLanguage } from "@lantharos/adler";
import { Catalog, type Args } from "../../i18n/src/core.ts";

const locale = feed<{ language: string; formats: string; source: string }>("kontur.locale")()!;
export const formats = locale.formats;
export const language = locale.language;
setAppLanguage(language);
const catalog = new Catalog(language, locale.source);

export const percent = new Intl.NumberFormat(formats, { style: "percent" }).format;
export const percentPoints = (points: number) => percent(points / 100);

export const t = (id: string, args?: Args) => catalog.format(id, args);

const byteUnits = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"];
const byteFormats: Intl.NumberFormat[] = [];

export function bytes(value: number) {
  let unit = 0;
  while (value >= 1000 && unit < byteUnits.length - 1) {
    unit++;
    value /= 1000;
  }
  const formatter = (byteFormats[unit] ??= new Intl.NumberFormat(formats, {
    style: "unit",
    unit: byteUnits[unit]!,
    unitDisplay: unit ? "short" : "long",
    maximumFractionDigits: 1,
  }));
  return formatter.format(value);
}

const lengths = new Intl.DurationFormat(formats, { style: "narrow" });

/** How long something took, from its seconds, in the two largest units that say something. */
export function duration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const parts = [
    ["days", Math.floor(total / 86400)],
    ["hours", Math.floor(total / 3600) % 24],
    ["minutes", Math.floor(total / 60) % 60],
    ["seconds", total % 60],
  ] as const;
  const first = Math.max(
    0,
    parts.findIndex(([, count]) => count),
  );
  const shown = total ? parts.slice(first, first + 2).filter(([, count]) => count) : [["seconds", 0] as const];
  return lengths.format(Object.fromEntries(shown));
}

const spans: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

/** How long ago something happened, from when it did in seconds. */
export function ago(at: number) {
  const delta = at - Date.now() / 1000;
  const span = spans.find(([, seconds]) => Math.abs(delta) >= seconds);
  if (!span) return t("ui-time-just-now");
  return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(Math.round(delta / span[1]), span[0]);
}
