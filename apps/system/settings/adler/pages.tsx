import type { Child } from "@lantharos/adler";
import type { IconName } from "@lantharos/kontur";
import { Accessibility } from "./accessibility/page";
import { Login } from "./accounts/login";
import { Accounts } from "./accounts/page";
import { SignIn } from "./accounts/signIn/page";
import { Colors } from "./appearance/colors";
import { DesktopPage } from "./appearance/desktop";
import { Glass } from "./appearance/glass";
import { AppIcons } from "./appearance/icons";
import { Appearance } from "./appearance/page";
import { Start } from "./appearance/start";
import { TextPage } from "./appearance/text";
import { Apps, Defaults, PermissionsPage } from "./apps/page";
import { StartupPage } from "./apps/startup";
import { CustomSounds } from "./audio/custom";
import { Effects } from "./audio/effects";
import { NotificationSounds } from "./audio/notifications";
import { SoundPage } from "./audio/page";
import { BluetoothPage } from "./connections/bluetooth";
import { NetworkPage } from "./connections/network/page";
import { Displays } from "./displays/page";
import { Encryption } from "./encryption/page";
import { Home } from "./home/page";
import { Cursors } from "./input/cursors/page";
import { CursorStore } from "./input/cursors/store";
import { Mouse } from "./input/mouse";
import { Devices } from "./input/page";
import { Pen } from "./input/pen";
import { Dictation } from "./keyboard/dictation";
import { Keyboard } from "./keyboard/page";
import { Shortcuts } from "./keyboard/shortcuts";
import { LanguageAndTime } from "./language/page";
import { LockScreen } from "./lock/page";
import { Power } from "./power/page";
import { Printers } from "./printers/page";
import { KeyringPage } from "./privacy/keyring/page";
import { Privacy } from "./privacy/page";
import { Remote } from "./privacy/remote/page";
import { Sharing } from "./privacy/sharing";
import { System } from "./system/page";
import { Taskbar } from "./taskbar/page";
import { Themes } from "./themes/page";
import { Updates } from "./updates/page";
import { WallpaperPage } from "./wallpaper/page";
import { Windows } from "./windows/page";

export type Section =
  | "home"
  | "network"
  | "bluetooth"
  | "display"
  | "sounds"
  | "power"
  | "input"
  | "appearance"
  | "windows"
  | "accessibility"
  | "privacy"
  | "accounts"
  | "apps"
  | "language"
  | "system";

export type Destination =
  | Section
  | "effects"
  | "custom"
  | "notificationSounds"
  | "keyboard"
  | "mouse"
  | "pen"
  | "printers"
  | "shortcuts"
  | "dictation"
  | "themes"
  | "wallpaper"
  | "taskbar"
  | "gust"
  | "glass"
  | "desktop"
  | "lock"
  | "text"
  | "icons"
  | "pointer"
  | "cursorStore"
  | "colors"
  | "encryption"
  | "keyring"
  | "remote"
  | "sharing"
  | "signIn"
  | "login"
  | "defaults"
  | "startup"
  | "permissions"
  | "updates";

export interface Navigation {
  editProfile(path: string): void;
  open(id: Destination): void;
  visible(id: Destination): boolean;
}

interface Page {
  title: string;
  icon: IconName;
  body(navigation: Navigation): Child;
  /** The section in the sidebar it belongs to, unless it’s one itself. */
  within?: Section;
  /** What an organization calls it when it hides it, unless that follows from its name. */
  path?: string;
  /** Other pages whose names and keywords find it. */
  finds?: string[];
}

export const pages: Record<Destination, Page> = {
  home: { title: "settings-page-home", icon: "house", body: Home },
  network: { title: "settings-page-network", icon: "wifi", body: NetworkPage, finds: ["wifi", "post"] },
  bluetooth: { title: "settings-page-bluetooth", icon: "bluetooth", body: BluetoothPage },
  display: { title: "settings-page-display", icon: "monitor", body: Displays },
  sounds: { title: "settings-page-sound", icon: "volume-2", body: SoundPage, path: "sound" },
  power: { title: "settings-page-power", icon: "battery-charging", body: Power },
  input: { title: "settings-page-devices", icon: "keyboard", body: Devices, finds: ["input"] },
  appearance: { title: "settings-page-appearance", icon: "palette", body: Appearance },
  windows: { title: "settings-page-windows", icon: "app-window", body: Windows, finds: ["tiling"] },
  accessibility: { title: "settings-page-accessibility", icon: "accessibility", body: Accessibility },
  privacy: { title: "settings-page-privacy-security", icon: "shield-check", body: Privacy },
  accounts: { title: "settings-page-accounts", icon: "user-round", body: Accounts, finds: ["users"] },
  apps: { title: "settings-page-apps", icon: "layout-grid", body: Apps },
  language: {
    title: "settings-page-language",
    icon: "languages",
    body: LanguageAndTime,
    finds: ["datetime", "region"],
  },
  system: { title: "settings-page-system", icon: "monitor-cog", body: System, finds: ["about"] },

  effects: { title: "settings-sound-system", icon: "bell", body: Effects, within: "sounds", path: "sound" },
  custom: {
    title: "settings-page-custom-sounds",
    icon: "music",
    body: CustomSounds,
    within: "sounds",
    path: "sound/custom",
  },
  notificationSounds: {
    title: "settings-sound-notification-apps",
    icon: "layout-grid",
    body: NotificationSounds,
    within: "sounds",
    path: "sound/notifications",
  },

  keyboard: { title: "settings-page-keyboard", icon: "keyboard", body: Keyboard, within: "input" },
  mouse: { title: "settings-page-mouse", icon: "mouse", body: Mouse, within: "input" },
  pen: { title: "settings-page-pen", icon: "input-tablet", body: Pen, within: "input", path: "pen" },
  printers: {
    title: "settings-page-printers",
    icon: "printer",
    body: Printers,
    within: "input",
    path: "printers",
  },
  shortcuts: { title: "settings-shortcuts-title", icon: "keyboard", body: Shortcuts, within: "input" },
  dictation: { title: "settings-dictation-title", icon: "mic", body: Dictation, within: "input" },

  themes: { title: "settings-page-themes", icon: "layers", body: Themes, within: "appearance" },
  wallpaper: { title: "settings-page-wallpaper", icon: "image", body: WallpaperPage, within: "appearance" },
  taskbar: { title: "settings-page-taskbar", icon: "panel-bottom", body: Taskbar, within: "appearance" },
  gust: {
    title: "settings-page-gust",
    icon: "layout-grid",
    body: Start,
    within: "appearance",
    path: "appearance/taskbar",
  },
  glass: { title: "settings-appearance-glass", icon: "blend", body: Glass, within: "appearance" },
  desktop: { title: "settings-appearance-desktop", icon: "monitor", body: DesktopPage, within: "appearance" },
  lock: { title: "settings-page-lock", icon: "lock", body: LockScreen, within: "appearance" },
  text: {
    title: "settings-appearance-text",
    icon: "type",
    body: TextPage,
    within: "appearance",
    path: "appearance/fonts",
    finds: ["fonts"],
  },
  icons: { title: "settings-appearance-icons", icon: "layout-grid", body: AppIcons, within: "appearance" },
  pointer: {
    title: "settings-page-cursors",
    icon: "mouse-pointer-2",
    body: Cursors,
    within: "appearance",
    path: "appearance/cursors",
    finds: ["cursors"],
  },
  cursorStore: {
    title: "settings-cursors-store",
    icon: "download",
    body: CursorStore,
    within: "appearance",
    path: "appearance/cursors",
  },
  colors: {
    title: "settings-page-colors",
    icon: "palette",
    body: Colors,
    within: "appearance",
    finds: ["corners"],
  },

  encryption: {
    title: "settings-page-encryption",
    icon: "lock-keyhole",
    body: Encryption,
    within: "privacy",
    path: "security/encryption",
    finds: ["security"],
  },
  keyring: {
    title: "settings-page-keyring",
    icon: "key-round",
    body: KeyringPage,
    within: "privacy",
    path: "security/keyring",
  },
  remote: {
    title: "settings-page-remote-login",
    icon: "terminal",
    body: Remote,
    within: "privacy",
    path: "security/remote-login",
  },
  sharing: { title: "settings-page-sharing", icon: "monitor-up", body: Sharing, within: "privacy" },

  signIn: {
    title: "settings-users-sign-in",
    icon: "key-round",
    body: SignIn,
    within: "accounts",
    path: "accounts/sign-in",
  },
  login: { title: "settings-page-login", icon: "lock", body: Login, within: "accounts" },

  defaults: { title: "settings-apps-defaults", icon: "layout-grid", body: Defaults, within: "apps" },
  startup: { title: "settings-apps-startup", icon: "app-window", body: StartupPage, within: "apps" },
  permissions: { title: "settings-apps-permissions", icon: "shield-check", body: PermissionsPage, within: "apps" },

  updates: {
    title: "settings-page-updates",
    icon: "download",
    body: Updates,
    within: "system",
    path: "system/update-settings",
    finds: ["update-settings"],
  },
};
