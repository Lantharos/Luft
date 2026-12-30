import { allowedPath, policy } from "./visibility";
import { t } from "@luft/porcelain";
import { hardware } from "./sections/shared";
import type { Destination } from "./pages";

declare const settingsRows: { page: string; title: string; english: string }[];

function destination(page: string, title: string): Destination {
  if (title === "settings-keyboard-sources" || title === "settings-keyboard-switch-source") return "keyboard";
  if (page === "input") return title.startsWith("settings-mouse-") ? "mouse" : "keyboard";
  if (page === "input/shortcuts") return "shortcuts";
  if (page === "input/dictation") return "dictation";
  if (page.startsWith("input/")) return "keyboard";
  if (page === "sound" || page === "sound/custom") {
    if (title === "settings-sound-notification-apps") return "notificationSounds";
    if (title === "settings-sound-custom" || title.startsWith("settings-sound-set")) return "custom";
    return page === "sound/custom" || title === "settings-sound-system" ? "effects" : "sounds";
  }
  if (page === "post" || page.startsWith("network/")) return "network";
  if (page === "security") return "privacy";
  if (page === "security/remote-login") return "remote";
  if (page === "system/update-settings") return "updates";
  if (title.startsWith("settings-homes-")) return "signIn";
  if (
    page === "accounts" &&
    [
      "settings-users-sign-in",
      "settings-users-keys",
      "settings-users-fingerprints",
      "settings-users-password-change-title",
    ].includes(title)
  )
    return "signIn";
  if (page === "accounts/add") return "accounts";
  return page.split("/").at(-1) as Destination;
}

function present(key: string) {
  const state = hardware();
  if (!state) return true;
  if (key.startsWith("settings-mouse-touchpad")) return state.touchpad;
  if (key.startsWith("settings-mouse-") && key !== "settings-mouse-speed") return state.mouse;
  if (key.startsWith("settings-keyboard-copilot")) return state.copilotKey;
  if (key.startsWith("settings-network-wifi")) return state.wifi;
  if (
    key.startsWith("settings-power-") &&
    ["health", "limit", "limit-applied", "show-percentage", "saver-low-battery", "suspend-battery"].includes(
      key.slice(15),
    )
  )
    return state.battery;
  return true;
}

export interface SearchRow {
  path: string;
  id: Destination;
  title: string;
  key: string;
  terms: string;
}

const related: Record<string, string> = {
  wifi: "network/wifi",
  post: "post",
  dictation: "input/dictation",
};

export function pageSearch(title: string, aliases: string[] = []) {
  const keys = [
    title,
    ...aliases.filter((key) => !related[key] || allowedPath(related[key])).map((key) => "settings-page-" + key),
  ];
  const terms = keys
    .flatMap((key) => [key, key + ".keywords"])
    .flatMap((key) => {
      const text = t(key);
      return text === key ? [] : [text];
    });
  if (title !== "settings-page-network") return terms.join(" ").toLocaleLowerCase();
  const hidden = ["wifi", "ethernet", "vpn", "firewall", "proxy"]
    .filter((key) => !allowedPath("network/" + key))
    .flatMap((key) => [key, t("settings-page-" + key).toLocaleLowerCase()]);
  return terms
    .join(", ")
    .toLocaleLowerCase()
    .split(",")
    .filter((word) => !hidden.includes(word.trim()))
    .join(" ");
}

export function rowSearch(visible: (id: Destination) => boolean) {
  let entries: SearchRow[] | undefined;
  let previousPolicy = policy();
  const index = () => {
    const seen = new Set<string>();
    const rows: SearchRow[] = [];
    for (const { page, title: key, english } of settingsRows) {
      if (page === "extensions" || key === "settings-login-signing-in" || !allowedPath(page)) continue;
      const id = destination(page, key);
      if (!visible(id) || (id === "input" && !visible("keyboard"))) continue;
      const title = t(key);
      const identity = id + " " + title;
      if (!title || title === key || title.includes("{$") || seen.has(identity)) continue;
      seen.add(identity);
      const keywordKey = key + ".keywords";
      const keywords = key.startsWith("settings-page-") ? t(keywordKey) : keywordKey;
      const terms = [title, english, keywords === keywordKey ? "" : keywords].join(" ").toLocaleLowerCase();
      rows.push({ id, path: page, title, key, terms });
    }
    return rows;
  };
  return (term: string) => {
    if (previousPolicy !== policy()) {
      previousPolicy = policy();
      entries = undefined;
    }
    const words = term.split(/\s+/);
    return (entries ??= index()).filter(
      (item) => words.every((word) => item.terms.includes(word)) && present(item.key),
    );
  };
}
