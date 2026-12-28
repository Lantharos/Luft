import { feed, setAppLanguage } from "@lantharos/adler";
import { Catalog, type Args } from "../i18n/src/core.ts";

const locale = feed<{ language: string; source: string }>("porcelain.locale")()!;
export const language = locale.language;
setAppLanguage(language);
const catalog = new Catalog(language, locale.source);

export const t = (id: string, args?: Args) => catalog.format(id, args);
