import { app, apps, createSignal, createMemo } from "@lantharos/adler";
import { colors, Dialog, Button, Switch, Icon, Scroll, t, enter } from "@luft/porcelain";
import { change, heading, options, read, row } from "../controls";
import { currentWallpaper } from "./desktop";
import { optionTiles } from "./navigation";
import { actionCard, tile, tileIcon } from "./choices";
import { AppRow, chooseApp } from "../sections/apps";
import { jump, setDialog } from "../sections/shared";
import { Slider } from "../devices/brightness";
import type { Navigation } from "../pages";
import { shortcuts } from "../keyboard/shortcuts";
import {
  GAPS,
  LAYOUTS,
  MODES,
  NEW_WINDOWS,
  type TilingMode,
  type TilingLayout,
} from "../../src/lib/panels/personalization/windows/options";

type Frame = [number, number, number, number];

function frames(mode: TilingMode, layout: TilingLayout, g: number): Frame[] {
  if (mode === "off")
    return [
      [110, 90, 620, 430],
      [560, 230, 660, 440],
      [260, 400, 520, 330],
    ];
  const height = 852 - 2 * g;
  if (mode === "scrolling") {
    const side = (1440 - g) / 2 - g;
    const width = ((1440 - g) * 2) / 3 - g;
    const focus = (1440 - width) / 2;
    return [
      [focus - g - side, g, side, height],
      [focus, g, width, height],
      [focus + width + g, g, side, height],
    ];
  }
  const width = 1440 - 3 * g;
  if (layout === "master") {
    const main = width * 0.55;
    const row = (height - 2 * g) / 3;
    return [[g, g, main, height], ...[0, 1, 2].map<Frame>((i) => [2 * g + main, g + i * (row + g), width - main, row])];
  }
  const half = width / 2,
    top = (height - g) / 2,
    right = 2 * g + half,
    quarter = (half - g) / 2;
  return [
    [g, g, half, height],
    [right, g, half, top],
    [right, top + 2 * g, quarter, top],
    [right + quarter + g, top + 2 * g, quarter, top],
  ];
}

function preview(mode: TilingMode, layout?: TilingLayout) {
  const [width, resize] = createSignal(0);
  const gap = createMemo(() => GAPS.find(({ value }) => value === read("luft.tiling-gaps"))!.pixels);
  const boxes = createMemo(() => frames(mode, layout ?? read<TilingLayout>("luft.tiling-layout"), gap()));
  return (
    <view
      class="w-full bg-hover rounded-[10px] overflow-hidden"
      style={() => ({ height: (width() * 900) / 1440 })}
      onLayout={(w) => resize(w)}
    >
      {() => {
        const path = currentWallpaper();
        return path && <image class="absolute inset-0 w-full h-full" src={path} fit="cover" />;
      }}
      {(mode === "tiling" ? [0, 2, 3, 1] : [0, 2, 1]).map((index) => (
        <view
          class="absolute overflow-hidden"
          style={() => {
            const [x, y, w, h] = boxes()[index]!;
            const scale = width() / 1440;
            const square = mode !== "off" && !gap();
            return {
              x: x * scale,
              y: y * scale,
              width: w * scale,
              height: h * scale,
              radius: square ? 0 : 8,
              background: colors.toolbar,
              opacity: 0.92,
              boxShadow: square ? undefined : { y: 6, blur: 18, color: "#00000024" },
              settle: "smooth",
            };
          }}
        >
          <view class="w-full bg-raised" style={{ height: "14%", maxHeight: 18 }} />
        </view>
      ))}
      <view class="absolute bottom-0 w-full bg-toolbar opacity-70" style={() => ({ height: width() / 30 })} />
    </view>
  );
}

const close = () => setDialog(null);
const ids = () => read<string[]>("luft.see-through-apps");
const seeThrough = (list: string[]) => change({ "luft.see-through-apps": list });
const amount = () => Math.round((1 - read<number>("luft.see-through-opacity")) * 100);
const percent = (n: number) => n + "%";

function addApp() {
  const available = apps()
    .filter((item) => item.launchable && !ids().includes(item.id))
    .map(({ id, name }) => ({ id, label: name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  chooseApp(t("settings-see-through-add-title"), available, null, (id) => {
    seeThrough([...ids(), id]);
    more();
  });
}

function placement() {
  setDialog(() => () => (
    <Dialog title={t("settings-tiling-new-windows")} onClose={more}>
      <view class="flex-col">
        {NEW_WINDOWS.map(({ value, label }) => (
          <view
            class="h-11 rounded-xl hover:bg-hover items-center px-2 gap-3"
            onClick={() => {
              change({ "luft.tiling-new-windows": value });
              more();
            }}
            accessibility={() => ({ role: "button", label: t(label), checked: read("luft.tiling-new-windows") === value })}
          >
            <view class="grow text-sm">{t(label)}</view>
            {() => read("luft.tiling-new-windows") === value && <Icon name="check" color={colors.accent} />}
          </view>
        ))}
      </view>
    </Dialog>
  ));
}

function more() {
  setDialog(() => () => (
    <Dialog
      title={t("settings-windows-more")}
      width={580}
      onClose={close}
      actions={<Button label={t("settings-more-done")} primary onClick={close} />}
    >
      <view
        class="min-h-0 flex-col"
        style={() => ({
          height: Math.min(
            440,
            160 + (read("luft.window-tiling") === "off" ? 0 : 66) + (ids().length ? 170 + 54 * ids().length : 0),
          ),
        })}
      >
        <Scroll>
          {() =>
            read("luft.window-tiling") !== "off" && (
              <view class="flex-col bg-raised px-4 rounded-[16px]">
                {jump(t("settings-tiling-new-windows"), placement, () =>
                  t(NEW_WINDOWS.find(({ value }) => value === read("luft.tiling-new-windows"))!.label),
                )}
              </view>
            )
          }
          {heading("settings-see-through")}
          <view class="flex-col bg-raised px-4 rounded-[16px]">
            {() =>
              ids().map((id) => {
                const info = app(id);
                const name = info.name || id;
                return (
                  <AppRow name={name} icon={info.icon}>
                    <Switch
                      label={t("settings-see-through-app", { app: name })}
                      checked
                      onChange={() => seeThrough(ids().filter((other) => other !== id))}
                    />
                  </AppRow>
                );
              })
            }
            <view
              class="h-12 gap-3 px-2 items-center hover:bg-hover rounded-xl"
              onClick={addApp}
              accessibility={{ role: "button", label: t("settings-see-through-add") }}
            >
              <Icon name="plus" />
              {t("settings-see-through-add")}
            </view>
          </view>
          <view class="px-2 pt-2 text-[13px] text-muted">{t("settings-see-through-description")}</view>
          {() =>
            !!ids().length && (
              <view class="flex-col bg-raised px-4 rounded-[16px] mt-4">
                {row(t("settings-see-through-amount"), <view class="tabular-nums">{() => percent(amount())}</view>)}
                <Slider
                  label={t("settings-see-through-amount")}
                  current={amount}
                  min={5}
                  max={80}
                  step={1}
                  format={percent}
                  apply={(v) => change({ "luft.see-through-opacity": (100 - v) / 100 })}
                />
                <view class="items-center py-3 gap-3">
                  <view class="flex-col grow min-w-0 gap-0.5">
                    <view>{t("settings-see-through-text")}</view>
                    <view class="text-[13px] text-muted">{t("settings-see-through-text-description")}</view>
                  </view>
                  <Switch
                    label={t("settings-see-through-text")}
                    checked={() => read<boolean>("luft.see-through-keep-text")}
                    onChange={(v) => change({ "luft.see-through-keep-text": v })}
                  />
                </view>
              </view>
            )
          }
        </Scroll>
      </view>
    </Dialog>
  ));
}

export function Windows({ visible, open }: Navigation) {
  const selected = createMemo(() => read<TilingMode>("luft.window-tiling"));
  return (
    <view class="flex-col gap-5">
      <view class="flex-col gap-2.5">
        <view class="px-2 text-[15px] font-semibold" accessibility={{ role: "heading" }}>
          {t("settings-tiling-mode")}
        </view>
        {optionTiles(
          MODES,
          selected,
          (value) => change({ "luft.window-tiling": value }),
          (mode) => preview(mode),
        )}
      </view>
      {() =>
        selected() === "tiling" && (
          <view class="flex-col gap-2.5" style={{ ...enter(0, 6), width: "66.667%" }}>
            <view class="px-2 text-[15px] font-semibold" accessibility={{ role: "heading" }}>
              {t("settings-tiling-layout")}
            </view>
            {optionTiles(
              LAYOUTS,
              () => read<TilingLayout>("luft.tiling-layout"),
              (value) => change({ "luft.tiling-layout": value }),
              (layout) => preview("tiling", layout),
            )}
          </view>
        )
      }
      <view class="flex-col gap-2">
        {() =>
          selected() !== "off" && (
            <view class="gap-2 flex-wrap">
              <view
                class="grow min-w-0 items-center bg-raised rounded-[18px] px-3 gap-2"
                style={{ minHeight: 60, minWidth: 384 }}
              >
                {tileIcon("columns-3")}
                <view class="grow flex-col min-w-0">
                  {options(
                    "luft.tiling-gaps",
                    "settings-tiling-gaps",
                    GAPS.map(({ value, label }) => [value, label]),
                  )}
                </view>
              </view>
              {visible("keyboard") &&
                actionCard("settings-tiling-shortcuts", "keyboard", () => {
                  open("keyboard");
                  shortcuts();
                })}
            </view>
          )
        }
        <view>{tile("luft.board", "settings-board", "layout-grid", "settings-board-description")}</view>
        <view>
          {tile("interface.enable-hot-corners", "settings-hot-corners", "mouse-pointer-2", "settings-hot-corners-description")}
        </view>
      </view>
      <view>
        <view
          class="items-center gap-2 h-9 rounded-xl bg-hover hover:bg-selected px-4"
          style={{ pressed: { opacity: 0.8 } }}
          accessibility={{ role: "button", label: t("settings-more") }}
          onClick={more}
        >
          <Icon name="ellipsis" size={15} color={colors.muted} />
          <view class="text-sm font-medium">{t("settings-more")}</view>
        </view>
      </view>
    </view>
  );
}
