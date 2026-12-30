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
