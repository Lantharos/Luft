import { Effects, CustomSounds, NotificationSounds } from "./audio/effects";
import { Themes } from "./visual/themes";
import { DesktopOptions, StartLooks } from "./visual/launcher";
import { AppIcons, Materials } from "./visual/styles";
import { Accessibility } from "./visual/accessibility";
import { Windows } from "./visual/windows";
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
import { picker } from "./sections/shared";
import { type Child } from "@lantharos/adler";
import { t, percent, percentPoints } from "@luft/porcelain";
import { Colors } from "./visual/colors";
import { Cursors, CursorStore } from "./visual/cursors";
import { Displays, Language, Power } from "./sections/devices";
import { SignIn } from "./accounts/signin";
import { Shortcuts } from "./keyboard/shortcuts";
import { Dictation } from "./keyboard/dictation";
import { AccountsPage, NetworkPage } from "./sections/services";
import { Keyboard, Mouse, Pen } from "./sections/input";
import { Apps, Defaults } from "./sections/applications";
import { System } from "./system/overview";
import { WEB_SEARCH } from "../src/lib/panels/personalization/appearance/taskbar/gust/options";

import { LockScreen } from "./lock/page";
import { Fonts, TextSize, textSize } from "./previews";
import { Group, adjust, change, read, toggle } from "./controls";

export interface Navigation {
  editProfile(path: string): void;
  open(id: Destination): void;
  visible(id: Destination): boolean;
}

export interface Page {
  icon: string;
  title: string;
  body(navigation: Navigation): Child;
  description?(): string;
}

const glassName = () => t("settings-appearance-glass-" + read("glass.material"));
const iconName = () => {
  const style = read("luft.app-icon-style");
  return t("settings-appearance-icons-" + (style === "default" ? "original" : style));
};
const size = () => percentPoints(textSize());

export const details = {
  themes: { title: "settings-page-themes", icon: "layers", body: Themes },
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
      <Materials />,
      <Group>
        {() =>
          read("glass.material") === "rina" &&
          adjust("glass.rina-frost", "settings-appearance-glass-frost", 0, 1, 0.05, percent)
        }
        {toggle("glass.blurs", "settings-appearance-glass-blurs", "wallpaper", "everything")}
        {toggle("glass.wallpaper-on-power-saver", "settings-appearance-glass-power-saver")}
      </Group>,
    ],
  },
  desktop: {
    title: "settings-appearance-desktop",
    icon: "monitor",
    body: DesktopOptions,
  },
  lock: {
    title: "settings-page-lock",
    icon: "lock",
    description: () => t("settings-lock-" + read("luft.lock-screen-clock")),
    body: LockScreen,
  },
  text: {
    title: "settings-appearance-text",
    icon: "type",
    description: size,
    body: () => [<TextSize />, <Fonts />],
  },
  icons: {
    title: "settings-appearance-icons",
    icon: "layout-grid",
    description: iconName,
    body: AppIcons,
  },
  pointer: {
    title: "settings-page-cursors",
    icon: "mouse-pointer-2",
    description: () => t("settings-taskbar-size-pixels", { size: read<number>("interface.cursor-size") }),
    body: Cursors,
  },
  cursorStore: { title: "settings-cursors-store", icon: "download", body: CursorStore },
  colors: { title: "settings-page-colors", icon: "palette", body: Colors },
};

export const panels = {
  encryption: { title: "settings-page-encryption", icon: "lock-keyhole", body: Encryption },
  updates: { title: "settings-page-updates", icon: "download", body: Updates },
  startup: { title: "settings-apps-startup", icon: "app-window", body: () => <Startup /> },
  permissions: { title: "settings-apps-permissions", icon: "shield-check", body: () => <Permissions /> },
  network: { title: "settings-page-network", icon: "wifi", body: NetworkPage },
  bluetooth: { title: "settings-page-bluetooth", icon: "bluetooth", body: BluetoothPage },
  display: { title: "settings-page-display", icon: "monitor", body: Displays },
  power: { title: "settings-page-power", icon: "battery-charging", body: Power },
  language: { title: "settings-page-language", icon: "languages", body: Language },
  apps: { title: "settings-page-apps", icon: "layout-grid", body: Apps },
  signIn: { title: "settings-users-sign-in", icon: "key-round", body: SignIn },
  shortcuts: { title: "settings-shortcuts-title", icon: "keyboard", body: Shortcuts },
  dictation: { title: "settings-dictation-title", icon: "mic", body: Dictation },
  accounts: { title: "settings-page-accounts", icon: "user-round", body: AccountsPage },
  system: { title: "settings-page-system", icon: "monitor-cog", body: System },
  gust: {
    title: "settings-page-gust",
    icon: "layout-grid",
    body: () => [
      <StartLooks />,
      <Group>
        {toggle("luft.taskbar-gust-button", "settings-gust-button")}
        {toggle("luft.gust-pin-new-apps", "settings-gust-pin-new-apps")}
        {picker(
          t("settings-gust-web"),
          WEB_SEARCH.map(({ value, label }) => ({ id: value, label })),
          () => read<string>("luft.search-web-engine"),
          (value) => change({ "luft.search-web-engine": value }),
        )}
      </Group>,
    ],
  },
  effects: { title: "settings-sound-system", icon: "bell", body: Effects },
  custom: { title: "settings-page-custom-sounds", icon: "music", body: CustomSounds },
  notificationSounds: { title: "settings-sound-notification-apps", icon: "layout-grid", body: NotificationSounds },
  sounds: { title: "settings-page-sound", icon: "volume-2", body: SoundPage },
  keyboard: { title: "settings-page-keyboard", icon: "keyboard", body: Keyboard },
  mouse: { title: "settings-page-mouse", icon: "mouse", body: () => <Mouse /> },
  printers: { title: "settings-page-printers", icon: "printer", body: Printers },
  pen: { title: "settings-page-pen", icon: "input-tablet", body: Pen },
  defaults: { title: "settings-apps-defaults", icon: "layout-grid", body: Defaults },
  windows: {
    title: "settings-page-windows",
    icon: "app-window",
    body: Windows,
  },
  accessibility: {
    title: "settings-page-accessibility",
    icon: "accessibility",
    body: Accessibility,
  },
  login: { icon: "lock", title: "settings-page-login", body: Login },
  sharing: { icon: "monitor-up", title: "settings-page-sharing", body: Sharing },
  remote: { icon: "terminal", title: "settings-page-remote-login", body: Remote },
  keyring: { icon: "key-round", title: "settings-page-keyring", body: KeyringPage },
  privacy: {
    title: "settings-page-privacy-security",
    icon: "shield-check",
    body: Privacy,
  },
};

export type Detail = keyof typeof details;
export type Destination = keyof typeof panels | Detail | "appearance" | "wallpaper" | "home" | "input";
