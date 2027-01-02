import { changeSettings, settings, shades, type Settings } from "../commands.ts";

export const TEXT_SIZES = { least: 8, most: 32, usual: 13 };
export const LINE_HEIGHT = 1.4;

export function change(patch: Partial<Settings>) {
  void changeSettings({ ...settings(), ...patch });
}

export function zoom(by: number) {
  const { least, most, usual } = TEXT_SIZES;
  change({ fontSize: by ? Math.min(most, Math.max(least, settings().fontSize + by)) : usual });
}

/** What is behind the text, through which the desktop shows as far as was chosen. */
export function backdrop() {
  const strength = Math.round((1 - settings().seeThrough) * 255);
  return shades().background + strength.toString(16).padStart(2, "0");
}
