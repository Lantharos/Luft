import { Login } from "./accounts/login";
import { KeyringPage } from "./privacy/keyring";
import { Remote } from "./privacy/remote";
import { Privacy, Sharing } from "./privacy/controls";
import { Encryption } from "./system/encryption";
import { Printers } from "./connections/printers";
import { BluetoothPage } from "./connections/bluetooth";
import { Updates } from "./updates/page";
import { Startup, Permissions } from "./sections/apps";
import { Taskbar } from "./sections/taskbar";
import { SoundPage } from "./sections/audio";
import { edit, jump, picker } from "./sections/shared";
import { type Child } from "@lantharos/adler";
import { t } from "@luft/porcelain";
import { schedule } from "./devices/clock";
import { Displays, Language, Power } from "./sections/devices";
import { ExtensionsPage } from "./extensions/page";
import { AccountsPage, NetworkPage } from "./sections/services";
import { Keyboard, Mouse, Pen, TypingAssist } from "./sections/input";
import { Apps, Defaults, System } from "./sections/system";
import { WEB_SEARCH } from "../src/lib/panels/personalization/appearance/taskbar/gust/options";

import { ClockStyles, TextSize, textSize } from "./previews";
import { adjust, change, section, stepper, motion, options, read, select, toggle } from "./controls";

interface Page {
  icon: string;
  title: string;
  body(): Child;
  description?(): string;
}

const cursorSize = () =>
  options("interface.cursor-size", "settings-accessibility-cursor-size", [
    [24, "settings-cursors-size-default"],
    [32, "settings-cursors-size-medium"],
    [48, "settings-cursors-size-large"],
    [64, "settings-cursors-size-larger"],
    [96, "settings-cursors-size-largest"],
  ]);
const glassName = () => t("settings-appearance-glass-" + read("glass.material"));
const iconName = () => {
  const style = read("luft.app-icon-style");
  return t("settings-appearance-icons-" + (style === "default" ? "original" : style));
};
const size = () => textSize() + "%";

export const details = {
  taskbar: {
    title: "settings-page-taskbar",
    icon: "panel-bottom",
    body: Taskbar,
  },
  glass: {
    title: "settings-appearance-glass",
    icon: "layers",
    description: glassName,
    body: () => [
      select("glass.material", "settings-appearance-glass-material", ["luca", "maris", "rina"], "settings-appearance-glass"),
      () =>
        read("glass.material") === "rina" &&
        adjust("glass.rina-frost", "settings-appearance-glass-frost", 0, 1, 0.05, (v) => Math.round(v * 100) + "%"),
      toggle("glass.blurs", "settings-appearance-glass-blurs", "wallpaper", "everything"),
      toggle("glass.wallpaper-on-power-saver", "settings-appearance-glass-power-saver"),
    ],
  },
  desktop: {
    title: "settings-appearance-desktop",
    icon: "monitor",
    body: () => [
      toggle("desktop.icons", "settings-desktop-icons"),
      select("desktop.arrangement", "settings-desktop-arrangement", ["grid", "free"]),
      select("desktop.sort", "settings-desktop-sort", ["name", "kind", "modified"]),
      select("desktop.size", "settings-desktop-size", ["small", "medium", "large"]),
      section(
        "settings-desktop-shown",
        ...["home", "trash", "drives", "network"].map((id) => toggle("desktop." + id, "settings-desktop-" + id)),
      ),
    ],
  },
  lock: {
    title: "settings-page-lock",
    icon: "lock",
    description: () => t("settings-lock-" + read("luft.lock-screen-clock")),
    body: () => [
      <ClockStyles />,
      select("luft.lock-screen-date", "settings-lock-date", ["above", "below"], "settings-lock"),
      select("luft.lock-screen-transition", "settings-lock-transition", ["fade", "slide"], "settings-lock"),
    ],
  },
  text: {
    title: "settings-appearance-text-size",
    icon: "type",
    description: size,
    body: () => [<TextSize />, toggle("seeing.high-contrast", "settings-accessibility-high-contrast")],
  },
  icons: {
    title: "settings-appearance-icons",
    icon: "layout-grid",
    description: iconName,
    body: () =>
      options("luft.app-icon-style", "settings-appearance-icons", [
        ["default", "settings-appearance-icons-original"],
        ["tinted", "settings-appearance-icons-tinted"],
        ["clear", "settings-appearance-icons-clear"],
        ["monochrome", "settings-appearance-icons-monochrome"],
      ]),
  },
  pointer: {
    title: "settings-pointer",
    icon: "mouse-pointer-2",
    description: () => t("settings-taskbar-size-pixels", { size: read<number>("interface.cursor-size") }),
    body: () => [
      cursorSize(),
      toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer"),
      toggle("interface.locate-pointer", "settings-accessibility-locate-pointer"),
    ],
  },
  colors: {
    title: "settings-page-colors",
    icon: "palette",
    body: () => [
      jump(
        t("settings-appearance-accent-custom"),
        () =>
          edit(
            t("settings-appearance-accent-custom"),
            read<string>("luft.accent-color") || "#ebcd98",
            (value) => change({ "luft.accent": "custom", "luft.accent-color": value }),
            (value) => /^#[0-9a-f]{6}$/i.test(value),
          ),
        () => (read("luft.accent") === "custom" ? read<string>("luft.accent-color") : ""),
      ),
      options("luft.dark-schedule", "settings-appearance-schedule", [
        ["off", "settings-network-proxy-off"],
        ["sunset", "settings-appearance-schedule-sunset"],
        ["custom", "settings-appearance-schedule-custom"],
      ]),
      () =>
        read("luft.dark-schedule") === "custom" && [
          schedule("luft.dark-schedule-from", "settings-appearance-dark-from"),
          schedule("luft.dark-schedule-to", "settings-appearance-light-from"),
        ],
      toggle("luft.theme-apps", "settings-appearance-theme-apps"),
      toggle("luft.pure-black", "settings-appearance-pure-black"),
      options("luft.rounded-window-corners", "settings-appearance-corners", [
        [true, "settings-appearance-corners-rounded"],
        [false, "settings-appearance-corners-square"],
      ]),
      motion(),
    ],
  },
} satisfies Record<string, Page>;

export const panels = {
  encryption: { title: "settings-page-encryption", icon: "lock-keyhole", body: Encryption },
  updates: { title: "settings-page-updates", icon: "download", body: Updates },
  startup: { title: "settings-apps-startup", icon: "app-window", body: Startup },
  permissions: { title: "settings-apps-permissions", icon: "shield-check", body: Permissions },
  network: { title: "settings-page-network", icon: "wifi", body: NetworkPage },
  bluetooth: { title: "settings-page-bluetooth", icon: "bluetooth", body: BluetoothPage },
  display: { title: "settings-page-display", icon: "monitor", body: Displays },
  power: { title: "settings-page-power", icon: "battery-charging", body: Power },
  language: { title: "settings-page-language", icon: "languages", body: Language },
  apps: { title: "settings-page-apps", icon: "layout-grid", body: Apps },
  extensions: { title: "settings-page-extensions", icon: "puzzle", body: ExtensionsPage },
  accounts: { title: "settings-page-accounts", icon: "user-round", body: AccountsPage },
  system: { title: "settings-page-system", icon: "monitor-cog", body: System },
  gust: {
    title: "settings-page-gust",
    icon: "layout-grid",
    body: () => [
      select("luft.gust-look", "settings-gust-look", ["panel", "palette"]),
      toggle("luft.taskbar-gust-button", "settings-gust-button"),
      toggle("luft.gust-pin-new-apps", "settings-gust-pin-new-apps"),
      picker(
        t("settings-gust-web"),
        WEB_SEARCH.map(({ value, label }) => ({ id: value, label })),
        () => read<string>("luft.search-web-engine"),
        (value) => change({ "luft.search-web-engine": value }),
      ),
    ],
  },
  sounds: { title: "settings-page-sound", icon: "volume-2", body: SoundPage },
  keyboard: { title: "settings-page-keyboard", icon: "keyboard", body: Keyboard },
  mouse: { title: "settings-page-mouse", icon: "mouse", body: Mouse },
  printers: { title: "settings-page-printers", icon: "printer", body: Printers },
  pen: { title: "settings-page-pen", icon: "input-tablet", body: Pen },
  defaults: { title: "settings-apps-defaults", icon: "layout-grid", body: Defaults },
  windows: {
    title: "settings-page-windows",
    icon: "app-window",
    body: () => [
      toggle("luft.board", "settings-board"),
      section(
        "settings-page-tiling",
        select("luft.window-tiling", "settings-tiling-mode", ["off", "tiling", "scrolling"]),
        select("luft.tiling-layout", "settings-tiling-layout", ["dwindle", "master"]),
        options("luft.tiling-new-windows", "settings-tiling-new-windows", [
          ["beside-focused", "settings-tiling-new-beside"],
          ["at-end", "settings-tiling-new-at-end"],
        ]),
        select("luft.tiling-gaps", "settings-tiling-gaps", ["none", "small", "medium", "large"]),
      ),
      section(
        "settings-see-through",
        stepper(
          "settings-see-through-amount",
          () => Math.round((1 - read<number>("luft.see-through-opacity")) * 100),
          (v) => change({ "luft.see-through-opacity": (100 - v) / 100 }),
          5,
          80,
          5,
          (v) => v + "%",
        ),
        toggle("luft.see-through-keep-text", "settings-see-through-text"),
      ),
    ],
  },
  accessibility: {
    title: "settings-page-accessibility",
    icon: "accessibility",
    body: () => [
      section(
        "settings-accessibility-seeing",
        toggle("access.screen-reader-enabled", "settings-accessibility-screen-reader"),
        toggle("access.screen-magnifier-enabled", "settings-accessibility-zoom"),
        () =>
          read("access.screen-magnifier-enabled") &&
          adjust("magnifier.mag-factor", "settings-accessibility-zoom-level", 1.25, 8, 0.25, (factor) =>
            t("settings-accessibility-zoom-factor", { factor }),
          ),
        toggle("interface.text-scaling-factor", "settings-accessibility-large-text", 1.25, 1),
        toggle("seeing.high-contrast", "settings-accessibility-high-contrast"),
        motion(),
        cursorSize(),
      ),
      section(
        "settings-accessibility-hearing",
        toggle("wm.visual-bell", "settings-accessibility-flash"),
        () =>
          read("wm.visual-bell") &&
          options("wm.visual-bell-type", "settings-accessibility-flash-type", [
            ["fullscreen-flash", "settings-accessibility-flash-screen"],
            ["frame-flash", "settings-accessibility-flash-window"],
          ]),
      ),
      <TypingAssist />,
      section(
        "settings-accessibility-pointing",
        toggle("typing.mousekeys-enable", "settings-accessibility-mouse-keys"),
        toggle("pointing.dwell-click-enabled", "settings-accessibility-dwell"),
        () =>
          read("pointing.dwell-click-enabled") &&
          adjust("pointing.dwell-time", "settings-accessibility-dwell-time", 0.2, 3, 0.1, (v) =>
            t("settings-adler-delay", { time: Math.round(v * 1000) }),
          ),
        toggle("pointing.secondary-click-enabled", "settings-accessibility-hold"),
        () =>
          read("pointing.secondary-click-enabled") &&
          adjust("pointing.secondary-click-time", "settings-accessibility-hold-time", 0.5, 3, 0.1, (v) =>
            t("settings-adler-delay", { time: Math.round(v * 1000) }),
          ),
        toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer"),
        toggle("interface.locate-pointer", "settings-accessibility-locate-pointer"),
      ),
    ],
  },
  login: { icon: "lock", title: "settings-page-login", body: Login },
  sharing: { icon: "monitor-up", title: "settings-page-sharing", body: Sharing },
  remote: { icon: "terminal", title: "settings-page-remote-login", body: Remote },
  keyring: { icon: "key-round", title: "settings-page-keyring", body: KeyringPage },
  privacy: {
    title: "settings-page-privacy",
    icon: "shield-check",
    body: () => [
      section(
        "settings-privacy-app-access",
        toggle("location.enabled", "settings-privacy-location-services"),
        toggle("privacy.disable-camera", "settings-privacy-camera-allow", false, true),
        toggle("privacy.disable-microphone", "settings-privacy-microphone-allow", false, true),
        toggle("luft.online-lookups", "settings-privacy-lookups"),
      ),
      section(
        "settings-privacy-screen-lock",
        toggle("screensaver.lock-enabled", "settings-privacy-lock-when-off"),
        adjust("screensaver.lock-delay", "settings-privacy-lock-after", 0, 3600, 60, (v) =>
          v ? t("settings-power-duration-minutes", { minutes: v / 60 }) : t("settings-privacy-lock-immediately"),
        ),
        toggle("notifications.show-in-lock-screen", "settings-lock-show-notifications"),
        toggle("luft.lock-screen-content", "settings-lock-show-content"),
      ),
      section(
        "settings-privacy-cleanup",
        toggle("privacy.remove-old-trash-files", "settings-privacy-empty-trash"),
        toggle("privacy.remove-old-temp-files", "settings-privacy-delete-temp"),
        toggle("housekeeping.remove-old-screenshots", "settings-privacy-delete-screenshots"),
        adjust("privacy.old-files-age", "settings-privacy-delete-after", 1, 365, 1, (days) =>
          t("settings-adler-days", { days }),
        ),
      ),
      <Privacy />,
    ],
  },
} satisfies Record<string, Page>;

export type Detail = keyof typeof details;
export type Destination = keyof typeof panels | Detail | "appearance" | "wallpaper" | "home" | "input";
