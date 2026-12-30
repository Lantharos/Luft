import { allowedPath } from "../visibility";
import { createEffect, createMemo, createSignal, feed, type Color } from "@lantharos/adler";
import { Button, Dialog, IconButton, Spinner, colors, t } from "@luft/porcelain";
import {
  EDGES,
  BUILT_IN_ELEMENTS,
  completeArrangement,
  DEFAULT_ARRANGEMENT,
  DEFAULT_BAR,
  parseArrangement,
  type Bars,
  type Box,
  type StoredArrangement,
} from "../../../../../packages/web/taskbar/src/index";
import { layTaskbar, SCREEN_WIDTH } from "../../src/lib/panels/personalization/appearance/scene/taskbar";
import type { Snapshot, Theme, Themes as Library } from "../../src/lib/bindings";
import { close, run } from "../connections/common";
import { themeFiles, setThemeFiles } from "../launch";
import { computer, dialog, edit, setDialog } from "../sections/shared";
import { wallpaperName } from "../wallpaper";
import { currentWallpaper } from "./desktop";

type Overview = { library: Library; current: Snapshot["settings"] };
const catalog = feed<Overview | null>("settings.themes");
const kestrel = "com.lantharos.luft";
const desktop = "org.gnome.desktop.interface";

function selection({ library, current }: Overview) {
  function matches(theme: Theme) {
    const settings = theme.settings[kestrel];
    return Object.entries(theme.settings).every(([schema, values]) =>
      Object.entries(values).every(([key, value]) => {
        if (settings?.["wallpaper-shuffle"] && library.shuffled[schema]?.includes(key)) return true;
        if (schema === desktop && key === "color-scheme" && (settings?.["dark-schedule"] ?? "off") !== "off")
          return true;
        return JSON.stringify(value) === JSON.stringify(current[schema]?.[key]);
      }),
    );
  }
  const applied = library.themes.find((theme) => theme.id === library.applied);
  return { selected: applied ?? library.themes.find(matches), changed: applied && !matches(applied) ? applied : null };
}

export function sampleWindows(
  width: number,
  height: number,
  dark: boolean,
  background: string,
  rounded: boolean,
  accent: Color,
) {
  const line = dark ? "#f3f3ef29" : "#1b1b1924";
  const frame = (back: boolean) => (
    <view
      class="absolute overflow-hidden"
      style={{
        x: Math.round(width * (back ? 0.46 : 0.14)),
        y: Math.round(height * (back ? 0.1 : 0.2)),
        width: back ? "40%" : "52%",
        height: back ? "46%" : "56%",
        opacity: back ? 0.94 : 1,
        radius: rounded ? 4 : 0,
        boxShadow: { y: 3, blur: 8, color: "#00000042" },
      }}
    >
      <view style={{ width: "30%", background: dark ? "#151514bb" : "#eeeeebbb" }} />
      <view class="grow flex-col" style={{ background }}>
        <view style={{ height: "18%" }} />
        <view class="rounded-full ml-2" style={{ background: line, width: "71%", height: "7%" }} />
        <view style={{ height: "9%" }} />
        <view class="rounded-full ml-2" style={{ background: line, width: "49%", height: "7%" }} />
        <view class="grow" />
        {!back && (
          <view class="ml-2" style={{ background: accent, width: "35%", height: "13%", radius: rounded ? 10 : 0 }} />
        )}
        <view style={{ height: "14%" }} />
      </view>
    </view>
  );
  return [frame(true), frame(false)];
}

function Scene({ theme, width }: { theme: Theme; width: number }) {
  const settings = theme.settings[kestrel];
  const dark = theme.settings[desktop]?.["color-scheme"] === "prefer-dark";
  const background = dark ? (settings?.["pure-black"] ? "#000000" : "#1c1c1a") : "#fbfbf9";
  const rounded = settings?.["rounded-window-corners"] !== false;
  const accent =
    settings?.accent === "white"
      ? "#ffffff"
      : settings?.accent === "custom"
        ? String(settings["accent-color"])
        : (theme.wallpaperAccent ?? colors.accent);
  const height = Math.round((width * 9) / 16);
  const stored = settings?.["taskbar-arrangement"] as StoredArrangement | undefined;
  const arrangement = completeArrangement(stored ? parseArrangement(stored) : DEFAULT_ARRANGEMENT, BUILT_IN_ELEMENTS);
  const bars = Object.fromEntries(
    EDGES.map((edge) => [edge, { ...DEFAULT_BAR, ...theme.settings[kestrel + ".taskbar." + edge] }]),
  ) as Bars;
  const scale = width / SCREEN_WIDTH;
  const layout = layTaskbar({ arrangement, bars, shown: true, gust: true }, (SCREEN_WIDTH * 9) / 16);
  const box = ({ x, y, width, height }: Box) => ({
    x: x * scale,
    y: y * scale,
    width: width * scale,
    height: height * scale,
  });
  return (
    <view class="w-full rounded-[12px] overflow-hidden bg-raised" style={{ height }}>
      {theme.wallpaper && (
        <image class="absolute inset-0 w-full h-full rounded-[12px]" src={theme.wallpaper} fit="cover" />
      )}
      {sampleWindows(width, height, dark, background, rounded, accent)}
      {layout.map((bar) => {
        const paint = bar.look === "accent" ? accent : bar.look === "transparent" ? "#00000000" : background;
        const radius = rounded ? (8 + bar.pad) * scale : 0;
        const mark = Math.max(1, bar.button * scale * 0.62);
        return (
          <>
            {bar.band && (
              <view
                class="absolute"
                style={{ ...box(bar.band), background: paint, radius: bar.shape === "bar" ? 0 : radius }}
              />
            )}
            {bar.islands.map((island) => (
              <view
                class="absolute items-center justify-evenly"
                style={{
                  ...box(island.box),
                  direction: bar.vertical ? "column" : "row",
                  background: bar.band ? undefined : paint,
                  radius,
                }}
              >
                {island.elements.map((element) =>
                  Array.from({ length: element === "dock" ? (bar.vertical ? 3 : 5) : 1 }, (_, index) => (
                    <view
                      style={{
                        width: element === "clock" && !bar.vertical ? mark * 2 : mark,
                        height: mark,
                        radius: rounded ? mark * 0.3 : 0,
                        background: element === "dock" && index === 0 ? accent : dark ? "#ffffff8a" : "#11111173",
                      }}
                    />
                  )),
                )}
              </view>
            ))}
          </>
        );
      })}
    </view>
  );
}

export function Themes() {
  const [width, resize] = createSignal(640);
  const [pending, setPending] = createSignal("");
  const [undo, setUndo] = createSignal<{ name: string; snapshot: Snapshot } | null>(null);
  const [notice, setNotice] = createSignal("");
  const preview = computer().preview;
  const busy = () => !!pending();
  const selected = createMemo(() => {
    const state = catalog();
    return state ? selection(state) : null;
  });
  const perform = <T,>(op: string, data?: unknown, done?: (value: T) => void) => {
    if (busy() || preview) return;
    setPending(op);
    setNotice("");
    run<T>(op, data, done, () => setPending(""));
  };
  const apply = (theme: Theme) =>
    perform<Snapshot>("apply", theme.id, (snapshot) => setUndo({ snapshot, name: theme.name }));
  const save = () =>
    edit(t("settings-themes-save-as"), "", (name) => perform("save", name.trim(), () => setUndo(null)));
  const fromWallpaper = () => {
    const path = currentWallpaper();
    if (path)
      edit(t("settings-themes-from-wallpaper"), wallpaperName(), (name) =>
        perform("fromWallpaper", { path, name: name.trim() }, () => setNotice(t("settings-themes-added", { name }))),
      );
  };
  const remove = ({ id, name }: Theme) =>
    setDialog(() => () => (
      <Dialog
        title={t("settings-themes-delete-title", { name })}
        onClose={close}
        actions={
          <Button
            primary
            destructive
            label={t("settings-themes-delete")}
            onClick={() => {
              close();
              perform("delete", id, () => setUndo(null));
            }}
          />
        }
      >
        <view class="text-sm text-muted">{t("settings-themes-delete-description")}</view>
      </Dialog>
    ));
  const more = (theme: Theme) => {
    const { id, name, user } = theme;
    setDialog(() => () => (
      <Dialog title={name} onClose={close}>
        <view class="flex-col gap-2">
          {user && (
            <Button
              label={t("settings-themes-rename")}
              onClick={() =>
                edit(t("settings-themes-rename"), name, (value) => perform("rename", { id, name: value.trim() }))
              }
            />
          )}
          <Button
            label={t("settings-themes-duplicate")}
            onClick={() => {
              close();
              perform("duplicate", id);
            }}
          />
          <Button
            label={t("settings-themes-export")}
            onClick={() => {
              close();
              perform<boolean>("export", id, (exported) => {
                if (exported) setNotice(t("settings-themes-exported", { name }));
              });
            }}
          />
          {user && <Button primary destructive label={t("settings-themes-delete")} onClick={() => remove(theme)} />}
        </view>
      </Dialog>
    ));
  };
  const load = (path?: string) =>
    perform<string | null>("import", path ?? null, (id) => {
      const installed = catalog()?.library.themes.find((theme) => theme.id === id);
      if (installed) setNotice(t("settings-themes-added", { name: installed.name }));
    });
  createEffect(() => {
    const file = themeFiles()[0];
    if (!file || busy() || dialog() || !allowedPath("appearance/themes")) return;
    const name = file
      .split("/")
      .at(-1)!
      .replace(/\.luft-theme$/i, "");
    const dismiss = () => {
      setThemeFiles((queue) => queue.slice(1));
      close();
    };
    setDialog(() => () => (
      <Dialog
        title={t("settings-themes-install-title", { name })}
        onClose={dismiss}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} onClick={dismiss} />
            <Button
              primary
              label={t("settings-themes-install")}
              disabled={preview}
              onClick={() => {
                load(file);
                dismiss();
              }}
            />
          </>
        }
      >
        <view class="text-sm text-muted">{t("settings-themes-install-description")}</view>
      </Dialog>
    ));
  });
  return (
    <view class="flex-col gap-3" onLayout={(w) => resize(w)}>
      {!preview && (
        <view class="gap-2 items-center justify-end flex-wrap">
          {() => busy() && <Spinner />}
          {() =>
            currentWallpaper() &&
            allowedPath("appearance/wallpaper") && (
              <IconButton
                icon="image"
                label={t("settings-themes-from-wallpaper")}
                disabled={busy}
                onClick={fromWallpaper}
              />
            )
          }
          <Button label={t("settings-themes-import")} disabled={busy} onClick={() => load()} />
          {() => (
            <Button
              primary
              label={t(selected()?.changed ? "settings-themes-save-new" : "settings-themes-save-as")}
              disabled={busy}
              onClick={save}
            />
          )}
        </view>
      )}
      {() => notice() && <view class="text-sm text-muted truncate">{notice}</view>}
      {() => {
        const previous = undo();
        return (
          previous && (
            <view class="gap-2 items-center px-1">
              <view class="grow min-w-0 text-sm text-muted truncate">
                {t("settings-themes-applied", { name: previous.name })}
              </view>
              <Button
                label={t("settings-themes-undo")}
                disabled={busy}
                onClick={() => perform("restore", previous.snapshot, () => setUndo(null))}
              />
            </view>
          )
        );
      }}
      {() => {
        const theme = selected()?.changed;
        return (
          theme && (
            <view class="gap-2 items-center px-1">
              <view class="grow min-w-0 text-sm text-muted truncate">
                {t("settings-themes-changed", { name: theme.name })}
              </view>
              {theme.user && !preview && (
                <Button
                  label={t("settings-themes-update")}
                  disabled={busy}
                  onClick={() => perform("update", theme.id)}
                />
              )}
            </view>
          )
        );
      }}
      {() => {
        const data = catalog();
        if (data === undefined)
          return (
            <view class="justify-center py-6">
              <Spinner />
            </view>
          );
        if (!data) return <view class="text-muted text-sm">{t("settings-change-failed")}</view>;
        const columns = Math.max(1, Math.floor((width() + 8) / 200));
        const size = Math.floor((width() + 8) / columns) - 8;
        return (
          <view class="flex-wrap gap-2">
            {data.library.themes.map((theme) => {
              const active = selected()?.selected === theme;
              const changed = selected()?.changed === theme;
              return (
                <view class="flex-col gap-1" style={{ width: size }}>
                  <view
                    class="rounded-[16px] p-0.5 border-[2px]"
                    style={{
                      borderColor: active ? (changed ? colors.muted : colors.accent) : "#00000000",
                      hover: active ? undefined : { borderColor: colors.line },
                      pressed: preview ? undefined : { opacity: 0.76 },
                    }}
                    accessibility={() => ({
                      role: "button",
                      label: theme.name,
                      checked: active,
                      disabled: preview || busy(),
                    })}
                    onClick={preview ? undefined : () => apply(theme)}
                  >
                    <Scene theme={theme} width={size - 8} />
                  </view>
                  <view class="items-center pl-1.5 gap-1">
                    <view class="text-[13px] grow min-w-0 truncate">{theme.name}</view>
                    {!preview && (
                      <IconButton
                        icon="ellipsis"
                        size={28}
                        label={t("settings-themes-more", { name: theme.name })}
                        disabled={busy}
                        onClick={() => more(theme)}
                      />
                    )}
                  </view>
                </view>
              );
            })}
          </view>
        );
      }}
    </view>
  );
}
