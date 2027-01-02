import { copyFile, print } from "@lantharos/adler";
import { notify, notifyError, t } from "@lantharos/kontur";
import { photoAsPng, setWallpaper, type Item } from "../commands.ts";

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
