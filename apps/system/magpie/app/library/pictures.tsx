import { createMemo } from "@lantharos/adler";
import { Empty, Loading, localized, t } from "@lantharos/kontur";
import { Albums } from "./albums.tsx";
import { query } from "./section.ts";
import { albums, foundPictures, pictures } from "./shots.ts";
import { Wall } from "./wall.tsx";

const BLEED = 16;
const months = localized((formats) => new Intl.DateTimeFormat(formats, { month: "long", year: "numeric", timeZone: "UTC" }));

const place = { offset: 0 };

export function Pictures() {
  const sections = createMemo(() => {
    const all: { key: string; label: string; count: number }[] = [];
    for (const { at } of foundPictures()) {
      const day = new Date(at);
      const key = `${day.getUTCFullYear()}-${day.getUTCMonth()}`;
      const last = all.at(-1);
      if (last?.key === key) last.count++;
      else all.push({ key, label: months().format(day), count: 1 });
    }
    return all;
  });
  /** The folder that holds all the others is no album itself. */
  const shown = createMemo(() => {
    const all = query() ? [] : [...albums().values()];
    return all.filter(({ path }) => !all.every((other) => `${other.path}/`.startsWith(`${path}/`)));
  });
  return (
    <Wall
      label={t("magpie-place-pictures")}
      items={foundPictures}
      shape={({ shape }) => shape}
      place={place}
      sections={sections}
      lead={<Albums albums={shown} bleed={BLEED} />}
      empty={() =>
        pictures.complete() ? (
          <Empty icon="image" title={t(query() ? "magpie-search-nothing" : "magpie-gallery-empty")} />
        ) : (
          <Loading label={t("magpie-place-pictures")} />
        )
      }
    />
  );
}
