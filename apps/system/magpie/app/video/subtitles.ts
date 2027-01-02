import { localized, t, type MenuGroups } from "@lantharos/kontur";
import type { Film } from "./film.ts";

const languages = localized((_, language) => new Intl.DisplayNames(language, { type: "language", fallback: "none" }));

/** The name of a language by its code, if the code means anything. */
const spoken = (code: string | null) => (code && /^[a-z]{2,3}$/i.test(code) ? languages().of(code) : undefined);

function name(code: string | null, title: string | null, index: number) {
  const language = spoken(code);
  const told = title && ![language, code].some((known) => known?.toLowerCase() === title.toLowerCase());
  if (language && told)
    return t("magpie-video-subtitle-named", { language, label: title });
  return language ?? title ?? t("magpie-video-subtitle-number", { number: index + 1 });
}

/** Every subtitle a film has, in itself and in the files beside it. */
export function subtitleMenu(film: Film): MenuGroups {
  const inside = film.tracks().map(({ id, language, title }) => ({ id, language, title, file: false }));
  const beside = film.files().map(({ path, language, title }) => ({ id: path, language, title, file: true }));
  const all = [...inside, ...beside];
  return [
    [{ label: t("magpie-video-subtitles-off"), checked: !film.subtitles(), onClick: () => film.pick(null) }],
    all.map(({ id, language, title, file }, index) => ({
      label: name(language, title, index),
      checked: film.subtitles() === id,
      onClick: () => film.pick(id, file),
    })),
  ];
}
