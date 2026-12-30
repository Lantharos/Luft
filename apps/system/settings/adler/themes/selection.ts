import type { Snapshot, Theme, Themes } from "../shared/types";

export const KESTREL = "com.lantharos.luft";
export const DESKTOP = "org.gnome.desktop.interface";

export interface Overview {
  library: Themes;
  current: Snapshot["settings"];
}

/** The theme in use, and the one it was before something in it was changed. */
export function selection({ library, current }: Overview) {
  function matches({ settings }: Theme) {
    const own = settings[KESTREL];
    const varies = (schema: string, key: string) =>
      (own?.["wallpaper-shuffle"] && library.shuffled[schema]?.includes(key)) ||
      (schema === DESKTOP && key === "color-scheme" && (own?.["dark-schedule"] ?? "off") !== "off");
    return Object.entries(settings).every(([schema, values]) =>
      Object.entries(values).every(
        ([key, value]) => varies(schema, key) || JSON.stringify(value) === JSON.stringify(current[schema]?.[key]),
      ),
    );
  }
  const applied = library.themes.find((theme) => theme.id === library.applied);
  return { selected: applied ?? library.themes.find(matches), changed: applied && !matches(applied) ? applied : null };
}
