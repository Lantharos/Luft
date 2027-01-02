import { createResource, windowFullscreen } from "@lantharos/adler";
import { t, type MenuGroups, type MenuItem } from "@lantharos/kontur";
import { otherApps } from "../commands.ts";
import { copyPhoto, printPhoto, useAsWallpaper } from "../photo/actions.ts";
import { startSlideshow } from "../photo/slideshow.ts";
import { viewport } from "../photo/view.tsx";
import { chooseToOpen, fileItems } from "./files.ts";
import { toggleFullscreen } from "./fullscreen.ts";
import { appItem } from "./problem.tsx";
import { open, siblings } from "./viewer.ts";

const several = () => siblings().filter((item) => item.kind === "image").length > 1;

/** What only some kinds of files offer. */
function ofKind(): MenuGroups {
  const item = open();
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
