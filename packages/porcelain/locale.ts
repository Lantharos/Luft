import { feed, setAppLanguage } from "@lantharos/adler";
import { Catalog, type Args } from "../i18n/src/core.ts";

const locale = feed<{ language: string; formats: string; source: string }>("porcelain.locale")()!;
export const formats = locale.formats;
export const language = locale.language;
setAppLanguage(language);
const catalog = new Catalog(language, locale.source);

export const percent = new Intl.NumberFormat(formats, { style: "percent" }).format;
export const percentPoints = (points: number) => percent(points / 100);

export const t = (id: string, args?: Args) => catalog.format(id, args);
