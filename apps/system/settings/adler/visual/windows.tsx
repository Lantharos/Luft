import { createMemo, type Style } from "@lantharos/adler";
import { change, heading, options, read, stepper } from "../controls";
import { showcase, tile, tileIcon } from "./choices";
import {
  GAPS,
  LAYOUTS,
  MODES,
  NEW_WINDOWS,
  type TilingMode,
  type TilingLayout,
} from "../../src/lib/panels/personalization/windows/options";

function pane(active = false, style?: Style) {
  return (
    <view
      class="flex-col overflow-hidden rounded-[6px]"
      style={{
        grow: 1,
        ...style,
        background: active ? { light: "#fffefaee", dark: "#353331f5" } : { light: "#e6e4dfda", dark: "#1e1c1bea" },
        boxShadow: { y: 2, blur: 8, color: "#00000048" },
      }}
    >
      <view class="shrink-0 bg-hover items-center justify-end gap-0.5 h-[12px] px-1">
        <view class="size-[4px] bg-selected rounded-full" />
        <view class="size-[4px] bg-selected rounded-full" />
      </view>
    </view>
  );
}

function scene(mode: TilingMode, w: number) {
  if (mode === "off")
    return (
      <view class="absolute inset-0">
        {pane(false, { position: "absolute", width: "52%", height: "58%", x: w * 0.08, y: 15 })}
        {pane(false, { position: "absolute", width: "48%", height: "49%", x: w * 0.39, y: 72 })}
        {pane(true, { position: "absolute", width: "50%", height: "53%", x: w * 0.26, y: 41 })}
      </view>
    );
  const g = (GAPS.find(({ value }) => value === read("luft.tiling-gaps"))!.pixels * w) / 1440;
  if (mode === "scrolling")
    return (
      <view class="absolute inset-0" style={{ gap: g, padding: [g, 0, g, 0] }}>
        {pane()}
        {pane(true, { width: "65%", grow: 0 })}
        {pane()}
      </view>
    );
  const layout = read<TilingLayout>("luft.tiling-layout");
  return (
    <view class="absolute inset-0" style={{ gap: g, padding: [g, g, g, g] }}>
      {pane(true, { width: 0, grow: layout === "master" ? 1.22 : 1 })}
      <view class="grow w-0 flex-col" style={{ gap: g }}>
        {pane()}
        {layout === "master" ? (
          [pane(), pane()]
        ) : (
          <view class="grow" style={{ gap: g }}>
            {pane()}
            {pane()}
          </view>
        )}
      </view>
    </view>
  );
}

export function Windows() {
  const selected = createMemo(() => read<TilingMode>("luft.window-tiling"));
  return (
    <>
      {heading("settings-tiling-mode")}
      {showcase(
        MODES.map((item) => ({
          ...item,
          icon: { off: "app-window", tiling: "layout-grid", scrolling: "columns-3" }[item.value],
        })),
        selected,
        (value) => change({ "luft.window-tiling": value }),
        scene,
      )}
      {() =>
        selected() === "tiling" &&
        options(
          "luft.tiling-layout",
          "settings-tiling-layout",
          LAYOUTS.map(({ value, label }) => [value, label]),
        )
      }
      {() =>
        selected() !== "off" && (
          <>
            {options(
              "luft.tiling-gaps",
              "settings-tiling-gaps",
              GAPS.map(({ value, label }) => [value, label]),
            )}
            {options(
              "luft.tiling-new-windows",
              "settings-tiling-new-windows",
              NEW_WINDOWS.map(({ value, label }) => [value, label]),
            )}
          </>
        )
      }
      <view class="gap-2 mt-5" style={{ wrap: true }}>
        {tile("luft.board", "settings-board", "layout-grid")}
        {tile("interface.enable-hot-corners", "settings-hot-corners", "mouse-pointer-2")}
      </view>
      {heading("settings-see-through")}
      <view class="gap-2" style={{ wrap: true }}>
        <view class="grow w-0 items-center rounded-[16px] bg-raised px-3 gap-3 py-1" style={{ minWidth: 355 }}>
          {tileIcon("blend")}
          <view class="grow min-w-0 flex-col">
            {stepper(
              "settings-see-through-amount",
              () => Math.round((1 - read<number>("luft.see-through-opacity")) * 100),
              (v) => change({ "luft.see-through-opacity": (100 - v) / 100 }),
              5,
              80,
              5,
              (v) => v + "%",
              48,
            )}
          </view>
        </view>
        {tile("luft.see-through-keep-text", "settings-see-through-text", "type")}
      </view>
    </>
  );
}
