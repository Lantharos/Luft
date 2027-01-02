import type { Child } from "@lantharos/adler";
import { NavTile, percentPoints, t, Tiles } from "@lantharos/kontur";
import { mainEdge, presetIn } from "@luft/taskbar";
import type { Page } from "../../commands";
import { pages, type Navigation } from "../../pages";
import { Cover } from "../../shared/screen";
import { read } from "../../shared/settings";
import { tint } from "../../shared/tints";
import { LockPicture } from "../lock/preview";
import { arrangement, bars, Desktop, visible } from "../taskbar/desktop";
import { Backdrop } from "../wallpaper/current";
import { mode, Style } from "./colors";
import { Examples } from "./icons";
import { textSize } from "./text";

const LARGE = 196;
const SMALL = 116;
const links = ["themes", "gust", "glass", "desktop", "pointer", "text"] as const;

function taskbar() {
  const preset = presetIn(arrangement(), bars());
  return preset
    ? t(`settings-taskbar-preset-${preset}`)
    : t(`settings-taskbar-shape-${bars()[mainEdge(visible())].shape}`);
}

function icons() {
  const style = read("luft.app-icon-style");
  return t(`settings-appearance-icons-${style === "default" ? "original" : style}`);
}

const values: Partial<Record<Page, () => string>> = {
  colors: () => t(`settings-appearance-style-${mode()}`),
  taskbar,
  gust: () => t(`settings-gust-look-${read("luft.gust-look")}`),
  glass: () => t(`settings-appearance-glass-${read("glass.material")}`),
  icons,
  pointer: () => t("settings-taskbar-size-pixels", { size: read("interface.cursor-size") }),
  text: () => percentPoints(textSize()),
};

function drawing(id: Page): Child {
  switch (id) {
    case "wallpaper":
      return <Backdrop />;
    case "lock":
      return <LockPicture />;
    case "colors":
      return () => <Style mode={mode()} height={SMALL} />;
    case "taskbar":
      return (
        <view class="absolute inset-0">
          <Desktop />
        </view>
      );
    case "icons":
      return () => <Examples row style={read("luft.app-icon-style")} />;
  }
}

export function Appearance({ open, visible }: Navigation) {
  const tile = (id: Page, height?: number) => (
    <NavTile
      label={t(pages[id].title)}
      icon={height ? undefined : pages[id].icon}
      plate={tint("look")}
      value={values[id]}
      picture={height && <Cover height={height}>{drawing(id)}</Cover>}
      onClick={() => open(id)}
    />
  );
  const large = (["wallpaper", "lock"] as const).filter(visible);
  const small = (["colors", "taskbar", "icons"] as const).filter(visible);
  return (
    <view class="flex-col gap-2">
      <Tiles columns={large.length}>{large.map((id) => tile(id, LARGE))}</Tiles>
      <Tiles fill columns={small.length} narrowest={200}>
        {small.map((id) => tile(id, SMALL))}
      </Tiles>
      <Tiles fill columns={3} narrowest={200}>
        {links.filter(visible).map((id) => tile(id))}
      </Tiles>
    </view>
  );
}
