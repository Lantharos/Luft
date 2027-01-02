import { createMemo, tw } from "@lantharos/adler";
import { colors, Icon, t } from "@lantharos/kontur";
import { read } from "../../shared/settings";

export function currentWallpaper() {
  const dark = read("interface.color-scheme") === "prefer-dark";
  return read(dark ? "background.picture-uri-dark" : "background.picture-uri");
}

export function wallpaperName(path = currentWallpaper()) {
  return (
    path
      ?.split("/")
      .pop()
      ?.replace(/\.[^.]+$/, "")
      .replace(/[-_]/g, " ") ?? t("settings-page-wallpaper")
  );
}

/** Fills whatever holds it with the wallpaper. */
export function Backdrop({ round }: { round?: boolean }) {
  const path = createMemo(currentWallpaper);
  const shape = round ? tw("rounded-full") : tw("rounded-small");
  return () =>
    path() ? (
      <image class="absolute inset-0 w-full h-full" style={shape} src={path()!} fit="cover" />
    ) : (
      <Icon name="image" size={32} color={colors.muted} />
    );
}
