import { createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, NavTile, percentPoints, t, Tiles } from "@luft/kontur";
import { mainEdge, presetIn } from "@luft/taskbar";
import { read } from "../shared/controls";
import { LockPicture } from "../lock/preview";
import { pages, type Destination, type Navigation } from "../pages";
import { arrangement, bars } from "../taskbar/desktop";
import { tint } from "../shared/tints";
import { Backdrop } from "../wallpaper/current";
import { textSize } from "./text";

const links = ["colors", "themes", "taskbar", "gust", "glass", "icons", "desktop", "pointer", "text"] as const;

function taskbar() {
  const preset = presetIn(arrangement(), bars());
  return t(preset ? "settings-taskbar-preset-" + preset : "settings-taskbar-shape-" + bars()[mainEdge(arrangement())].shape);
}

function style() {
  if (read("luft.dark-schedule") !== "off") return t("settings-appearance-style-auto");
  return t("settings-appearance-style-" + (read("interface.color-scheme") === "prefer-dark" ? "dark" : "light"));
}

function icons() {
  const style = read("luft.app-icon-style");
  return t("settings-appearance-icons-" + (style === "default" ? "original" : style));
}

const values: Partial<Record<Destination, () => string>> = {
  colors: style,
  taskbar,
  gust: () => t("settings-gust-look-" + read("luft.gust-look")),
  glass: () => t("settings-appearance-glass-" + read("glass.material")),
  icons,
  pointer: () => t("settings-taskbar-size-pixels", { size: read<number>("interface.cursor-size") }),
  text: () => percentPoints(textSize()),
};

function PictureTile({ label, onClick, children }: { label: string; onClick: () => void; children: Child }) {
  const [width, resize] = createSignal(0);
  return (
    <view
      class="flex-col gap-2.5 p-2 pb-2.5 rounded-group bg-raised hover:bg-hover"
      style={{ pressed: { background: colors.selected } }}
      accessibility={{ role: "button", label }}
      onClick={onClick}
    >
      <view
        class="w-full items-center justify-center rounded-small overflow-hidden bg-recess"
        style={() => ({ height: Math.round((width() * 9) / 16) })}
        onLayout={resize}
      >
        {children}
      </view>
      <view class="items-center gap-2 px-1.5">
        <view class="grow min-w-0 text-body font-medium truncate">{label}</view>
        <Icon name="chevron-right" size={14} color={colors.muted} />
      </view>
    </view>
  );
}

export function Appearance({ open, visible }: Navigation) {
  const pictures = (["wallpaper", "lock"] as const).filter(visible);
  return (
    <view class="flex-col gap-2">
      <Tiles columns={pictures.length}>
        {pictures.map((id) => (
          <PictureTile label={t("settings-page-" + id)} onClick={() => open(id)}>
            {id === "lock" ? <LockPicture /> : <Backdrop />}
          </PictureTile>
        ))}
      </Tiles>
      <Tiles columns={3}>
        {links.filter(visible).map((id) => (
          <NavTile
            label={t(pages[id].title)}
            icon={pages[id].icon}
            plate={tint("look")}
            value={values[id]}
            onClick={() => open(id)}
          />
        ))}
      </Tiles>
    </view>
  );
}
