import { copyFile, print } from "@lantharos/adler";
import { notify, notifyError, panelInset, t } from "@lantharos/kontur";
import { changeLooks, looks, photoAsPng, setWallpaper, type Item } from "../commands.ts";
import { DOCK } from "../shell/dock.tsx";
import { makeRoom } from "../shell/shape.ts";
import { siblings } from "../shell/viewer.ts";

/** Shows the photos beside the open one below it, or hides them. The photo keeps its size. */
export function toggleStrip() {
  const strip = !looks().strip;
  void changeLooks({ ...looks(), strip });
  if (siblings().length > 1) makeRoom(strip ? DOCK - panelInset : panelInset - DOCK);
}

export const copyPhoto = ({ path }: Item) =>
  photoAsPng(path).then(
    (png) => {
      copyFile(png, "image/png");
      notify(t("magpie-copied"));
    },
    () => notify(t("magpie-photo-copy-failed")),
  );

export const printPhoto = ({ path, name }: Item) =>
  photoAsPng(path)
    .then((png) => print({ title: name, pictures: [png] }))
    .catch(() => notify(t("magpie-print-failed")));

export const useAsWallpaper = ({ path }: Item) =>
  setWallpaper(path).then(
    (style) => notify(t(style === "dark" ? "magpie-photo-wallpaper-dark" : "magpie-photo-wallpaper-light")),
    notifyError,
  );
