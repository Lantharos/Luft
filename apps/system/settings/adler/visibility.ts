import { feed } from "@lantharos/adler";
import type { Destination } from "./pages";

interface Policy {
  hidden: string[];
  oneApp: boolean;
  oneAppAccounts: string[];
  kiosk: string | null;
  language: string | null;
  timezone: string | null;
}

export const policy = feed<Policy>("settings.policy");
const limited = new Set(["network", "network/wifi", "sound", "sound/custom"]);
const paths: Partial<Record<Destination, string>> = {
  sounds: "sound",
  effects: "sound",
  custom: "sound/custom",
  notificationSounds: "sound/notifications",
  remote: "security/remote-login",
  encryption: "security/encryption",
  keyring: "security/keyring",
  sharing: "privacy/sharing",
  login: "accounts/login",
  signIn: "accounts/sign-in",
  updates: "system/update-settings",
  gust: "appearance/taskbar",
  cursorStore: "appearance/cursors",
  pointer: "appearance/cursors",
  text: "appearance/fonts",
};

export function allowedPath(path: string) {
  const { oneApp, hidden } = policy()!;
  if (oneApp && !limited.has(path)) return false;
  return !hidden.some((key) => path === key || path.startsWith(key + "/"));
}

export function allowedPage(id: Destination, parent: Destination) {
  const path = paths[id] ?? (id === parent || id === "pen" || id === "printers" ? id : parent + "/" + id);
  return allowedPath(path) && (id === parent || allowedPath(paths[parent] ?? parent));
}
