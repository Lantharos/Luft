import { type Child } from "@lantharos/adler";
import { t } from "@luft/porcelain";
import { Desktop } from "./wallpaper";
import { ClockStyles, TextSize, textSize } from "./previews";
import { heading, motion, options, read, select, toggle } from "./controls";

interface Page {
  icon: string;
  title: string;
  body(): Child;
  description?(): string;
}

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
    body: () => [
      <view class="h-[236px] mb-4">
        <Desktop />
      </view>,
      toggle("luft.taskbar-shown", "settings-taskbar-shown"),
      toggle("luft.taskbar-show-pinned", "settings-taskbar-show-pinned"),
      toggle("luft.taskbar-badges", "settings-taskbar-badges"),
      toggle("luft.taskbar-displays", "settings-taskbar-every-display", "all", "primary"),
      toggle("luft.taskbar-windows-per-display", "settings-taskbar-per-display"),
    ],
  },
  glass: {
    title: "settings-appearance-glass",
    icon: "layers",
    description: glassName,
    body: () => [
      select("glass.material", "settings-appearance-glass-material", ["luca", "maris", "rina"], "settings-appearance-glass"),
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
      heading("settings-desktop-shown"),
      ...["home", "trash", "drives", "network"].map((id) => toggle("desktop." + id, "settings-desktop-" + id)),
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
      options("interface.cursor-size", "settings-accessibility-cursor-size", [
        [24, "settings-cursors-size-default"],
        [32, "settings-cursors-size-medium"],
        [48, "settings-cursors-size-large"],
        [64, "settings-cursors-size-larger"],
        [96, "settings-cursors-size-largest"],
      ]),
      toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer"),
      toggle("interface.locate-pointer", "settings-accessibility-locate-pointer"),
    ],
  },
  colors: {
    title: "settings-page-colors",
    icon: "palette",
    body: () => [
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
  sounds: {
    title: "settings-sound-system",
    icon: "volume-2",
    body: () =>
      ["notifications", "devices", "volume-feedback", "screenshots", "recording", "sign-in", "keyboard"].map((key) =>
        toggle("sounds." + key, "settings-sound-kind-" + (key === "volume-feedback" ? "volume" : key)),
      ),
  },
  keyboard: {
    title: "settings-page-keyboard",
    icon: "keyboard",
    body: () => [
      toggle("keyboard.repeat", "settings-keyboard-repeat"),
      toggle("access.screen-keyboard-enabled", "settings-accessibility-osk"),
      heading("settings-accessibility-typing-assist"),
      toggle("typing.stickykeys-enable", "settings-accessibility-sticky-keys"),
      toggle("typing.slowkeys-enable", "settings-accessibility-slow-keys"),
      toggle("typing.bouncekeys-enable", "settings-accessibility-bounce-keys"),
    ],
  },
  mouse: {
    title: "settings-page-mouse",
    icon: "mouse",
    body: () => [
      heading("settings-mouse-mouse"),
      options("mouse.left-handed", "settings-mouse-primary-button", [
        [false, "settings-mouse-primary-button-left"],
        [true, "settings-mouse-primary-button-right"],
      ]),
      toggle("mouse.natural-scroll", "settings-mouse-natural-scrolling"),
      heading("settings-mouse-touchpad"),
      toggle("touchpad.tap-to-click", "settings-mouse-touchpad-tap"),
      toggle("touchpad.natural-scroll", "settings-mouse-touchpad-natural-scrolling"),
      toggle("touchpad.disable-while-typing", "settings-mouse-touchpad-disable-typing"),
    ],
  },
  windows: {
    title: "settings-page-windows",
    icon: "app-window",
    body: () => [
      toggle("luft.board", "settings-board"),
      heading("settings-page-tiling"),
      select("luft.window-tiling", "settings-tiling-mode", ["off", "tiling", "scrolling"]),
      select("luft.tiling-layout", "settings-tiling-layout", ["dwindle", "master"]),
      select("luft.tiling-gaps", "settings-tiling-gaps", ["none", "small", "medium", "large"]),
    ],
  },
  accessibility: {
    title: "settings-page-accessibility",
    icon: "accessibility",
    body: () => [
      heading("settings-accessibility-seeing"),
      toggle("access.screen-reader-enabled", "settings-accessibility-screen-reader"),
      toggle("access.screen-magnifier-enabled", "settings-accessibility-zoom"),
      toggle("seeing.high-contrast", "settings-accessibility-high-contrast"),
      motion(),
      heading("settings-accessibility-pointing"),
      toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer"),
      toggle("interface.locate-pointer", "settings-accessibility-locate-pointer"),
    ],
  },
  privacy: {
    title: "settings-page-privacy",
    icon: "shield-check",
    body: () => [
      heading("settings-privacy-app-access"),
      toggle("location.enabled", "settings-privacy-location-services"),
      toggle("privacy.disable-camera", "settings-privacy-camera-allow", false, true),
      toggle("privacy.disable-microphone", "settings-privacy-microphone-allow", false, true),
      heading("settings-privacy-screen-lock"),
      toggle("screensaver.lock-enabled", "settings-privacy-lock-when-off"),
      heading("settings-page-privacy"),
      toggle("privacy.remember-recent-files", "settings-privacy-file-history"),
    ],
  },
} satisfies Record<string, Page>;

export type Detail = keyof typeof details;
export type Destination = keyof typeof panels | Detail | "appearance" | "wallpaper";
