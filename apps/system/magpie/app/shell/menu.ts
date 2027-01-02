import { createResource, windowFullscreen } from "@lantharos/adler";
import { localized, t, type MenuGroups, type MenuItem } from "@lantharos/kontur";
import { otherApps } from "../commands.ts";
import { printDocument } from "../document/actions.ts";
import { reader } from "../document/view.tsx";
import { font } from "../font/view.tsx";
import { copyPhoto, printPhoto, useAsWallpaper } from "../photo/actions.ts";
import { startSlideshow } from "../photo/slideshow.ts";
import { viewport } from "../photo/view.tsx";
import type { Film } from "../video/film.ts";
import { film } from "../video/view.tsx";
import { chooseToOpen, fileItems } from "./files.ts";
import { toggleFullscreen } from "./fullscreen.ts";
import { appItem } from "./problem.tsx";
import { open, siblings } from "./viewer.ts";

const several = () => siblings().filter((item) => item.kind === "image").length > 1;

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const number = localized((formats) => new Intl.NumberFormat(formats));
const rateName = (rate: number) =>
  rate === 1 ? t("magpie-video-speed-normal") : t("magpie-video-speed-rate", { rate: number().format(rate) });

const speeds = (film: Film): MenuItem => ({
  label: t("magpie-video-speed"),
  icon: "gauge",
  submenu: () => [
    RATES.map((rate) => ({ label: rateName(rate), checked: film.rate() === rate, onClick: () => film.setRate(rate) })),
  ],
});

/** What only some kinds of files offer. */
function ofKind(): MenuGroups {
  const item = open();
  const shownFilm = film();
  if (shownFilm) return [[speeds(shownFilm)]];
  const shownDocument = reader();
  if (shownDocument) {
    const { find, zoom } = shownDocument;
    return [
      [{ label: t("magpie-document-find"), icon: "search", trailing: t("kontur-key-ctrl") + "+F", onClick: find.start }],
      [
        zoom.zoomed() && {
          label: t("magpie-document-fit-width"),
          icon: "move-horizontal",
          trailing: "0",
          onClick: zoom.fit,
        },
      ],
      [
        {
          label: t("magpie-print"),
          icon: "document-print",
          trailing: t("kontur-key-ctrl") + "+P",
          onClick: () => void printDocument(item!),
        },
      ],
    ];
  }
  const shownFont = font();
  if (shownFont) {
    const { face, status, busy, use, remove } = shownFont;
    return [
      [
        {
          label: t("magpie-font-use-system"),
          icon: "type",
          disabled: busy(),
          onClick: () => void use("interface"),
        },
        face().monospace && {
          label: t("magpie-font-use-monospace"),
          icon: "code",
          disabled: busy(),
          onClick: () => void use("monospace"),
        },
      ],
      [
        status() === "user" && {
          label: t("magpie-font-remove"),
          icon: "trash-2",
          disabled: busy(),
          onClick: () => void remove(),
        },
      ],
    ];
  }
  if (item?.kind !== "image") return [];
  const shown = viewport();
  return [
    [
      several() && { label: t("magpie-photo-slideshow"), icon: "play", trailing: "F5", onClick: startSlideshow },
      { label: t("magpie-photo-flip"), icon: "flip-horizontal-2", disabled: !shown, onClick: () => shown!.flip() },
    ],
    [
      { label: t("magpie-photo-copy"), icon: "copy", onClick: () => void copyPhoto(item) },
      { label: t("magpie-print"), icon: "document-print", onClick: () => void printPhoto(item) },
      { label: t("magpie-photo-wallpaper"), icon: "image", onClick: () => void useAsWallpaper(item) },
    ],
  ];
}

/** Everything else that can be done with the open file. */
export function createMore() {
  const apps = createResource(() => open()?.path, otherApps);
  const openWith = (): MenuItem | false =>
    !!apps()?.length && {
      label: t("magpie-open-with"),
      icon: "app-window",
      submenu: () => [apps()!.map((app) => appItem(app, open()!.path))],
    };
  return (): MenuGroups => [
    ...ofKind(),
    [
      {
        label: t(windowFullscreen() ? "magpie-video-leave-fullscreen" : "magpie-video-fullscreen"),
        icon: windowFullscreen() ? "minimize" : "maximize",
        trailing: "F11",
        onClick: toggleFullscreen,
      },
    ],
    [...(open() ? fileItems(open()!) : []), openWith()],
    [{ label: t("magpie-open"), icon: "file", onClick: () => void chooseToOpen() }],
  ];
}
