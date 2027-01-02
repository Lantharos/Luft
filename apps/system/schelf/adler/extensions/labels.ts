import type { PlainMessageId } from "@lantharos/kontur";

/** What to say about where an extension is from. */
export const ORIGINS: Record<string, PlainMessageId> = {
  store: "settings-extensions-from-store",
  "store-sandboxed": "settings-extensions-from-store-sandboxed",
  copy: "settings-extensions-from-copy",
  development: "settings-extensions-from-development",
  folder: "settings-extensions-from-folder",
  own: "settings-extensions-from-own",
};

/** Why an extension doesn’t run. */
export const STOPPED: Record<string, PlainMessageId> = {
  failed: "settings-extensions-failed",
  crashed: "settings-extensions-crashed",
  invalid: "settings-extensions-invalid",
  "store-only": "settings-extensions-store-only",
};

/** What an extension may do. */
export const PERMISSIONS: Record<string, PlainMessageId> = {
  wallpaper: "settings-extensions-permission-wallpaper",
  "quick-settings": "settings-extensions-permission-quick-settings",
  taskbar: "settings-extensions-permission-taskbar",
  search: "settings-extensions-permission-search",
  notifications: "settings-extensions-permission-notifications",
  weather: "settings-extensions-permission-weather",
  location: "settings-extensions-permission-location",
  media: "settings-extensions-permission-media",
  popups: "settings-extensions-permission-popups",
  typing: "settings-extensions-permission-typing",
  sounds: "settings-extensions-permission-sounds",
  "audio-levels": "settings-extensions-permission-audio-levels",
  calls: "settings-extensions-permission-calls",
  "locked-sounds": "settings-extensions-permission-locked-sounds",
  "input-sounds": "settings-extensions-permission-input-sounds",
  "do-not-disturb": "settings-extensions-permission-do-not-disturb",
  "screen-effects": "settings-extensions-permission-screen-effects",
  clipboard: "settings-extensions-permission-clipboard",
  "file-actions": "settings-extensions-permission-file-actions",
  calendar: "settings-extensions-permission-calendar",
};
