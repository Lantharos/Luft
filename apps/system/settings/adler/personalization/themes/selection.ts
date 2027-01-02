import type { Theme, Themes } from "../../commands";

export const KESTREL = "com.lantharos.luft";
export const DESKTOP = "org.gnome.desktop.interface";

/** The theme in use, and the one it was before something in it was changed. */
export function selection({ themes, applied: id, current, shuffled }: Themes) {
  function matches({ settings }: Theme) {
    const own = settings[KESTREL];
    const varies = (schema: string, key: string) =>
      (own?.["wallpaper-shuffle"] && shuffled[schema]?.includes(key)) ||
      (schema === DESKTOP && key === "color-scheme" && (own?.["dark-schedule"] ?? "off") !== "off");
    return Object.entries(settings).every(([schema, values]) =>
      Object.entries(values).every(
        ([key, value]) => varies(schema, key) || JSON.stringify(value) === JSON.stringify(current[schema]?.[key]),
      ),
    );
  }
  const applied = themes.find((theme) => theme.id === id);
  return { selected: applied ?? themes.find(matches), changed: applied && !matches(applied) ? applied : null };
}
