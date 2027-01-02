import { feed, post } from "@lantharos/adler/shell";

export interface Settings {
  fontSize: number;
  scrollback: number;
  cursorStyle: "block" | "bar" | "underline";
  cursorBlink: boolean;
  /** How much of the desktop shows behind the text, from 0 to 1. */
  seeThrough: number;
  scheme: "system" | "light" | "dark";
  tabs: "top" | "side";
  shell: string | null;
  copyOnSelect: boolean;
  clipboardReads: boolean;
}

export interface Shades {
  dark: boolean;
  background: string;
  foreground: string;
  cursor: string;
  ansi: string[];
}

export const TEXT_SIZES = { least: 8, most: 32, usual: 13 };
export const LINE_HEIGHT = 1.4;

const received = feed<Settings>("terminal.settings");
const colors = feed<Shades>("terminal.colors");
export const settings = () => received()!;
export const shades = () => colors()!;

export function change(patch: Partial<Settings>) {
  post("terminal.settings", { ...settings(), ...patch });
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
