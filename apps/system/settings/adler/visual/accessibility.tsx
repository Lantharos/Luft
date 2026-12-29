import { createMemo, motion } from "@lantharos/adler";
import { colors, Dialog, Icon, Button, t, formats } from "@luft/porcelain";
import { change, heading, options, read } from "../controls";
import { TypingOptions } from "../sections/input";
import { chooseOption, computer, setDialog } from "../sections/shared";
import { Slider } from "../devices/brightness";
import { optionTiles } from "./navigation";
import { actionCard, showcase, tile, toggleTile, tileIcon } from "./choices";

const sizes = [
  [24, "default"],
  [32, "medium"],
  [48, "large"],
  [64, "larger"],
  [96, "largest"],
] as const;
export function CursorSize() {
  return (
    <>
      {heading("settings-accessibility-cursor-size")}
      <view class="gap-1 p-1 bg-raised rounded-[17px]" style={{ wrap: true }}>
        {sizes.map(([size, id]) => {
          const label = t("settings-cursors-size-" + id);
          const active = () => read("interface.cursor-size") === size;
          return (
            <view
              class="grow w-0 items-center justify-center gap-1.5 rounded-[14px] flex-col py-2"
              onClick={() => change({ "interface.cursor-size": size })}
              accessibility={() => ({ role: "button", label, checked: active() })}
              style={() => ({
                minWidth: 74,
                background: active() ? colors.pressed : undefined,
                hover: { background: active() ? colors.pressed : colors.hover },
                boxShadow: active() ? { y: 1, blur: 4, color: "#00000028" } : undefined,
              })}
            >
              <view class="items-center justify-center h-10">
                <Icon name="mouse-pointer-2" size={Math.round(12 + size * 0.3)} />
              </view>
              <view class="text-[13px] text-center">{label}</view>
            </view>
          );
        })}
      </view>
    </>
  );
}

const modes = [
  { value: "full", icon: "sparkles", label: "settings-accessibility-motion-full" },
  { value: "reduced", icon: "move-horizontal", label: "settings-accessibility-motion-reduced" },
  { value: "off", icon: "pause", label: "settings-accessibility-motion-off" },
] as const;

type MotionMode = (typeof modes)[number]["value"];

function motionSample(mode: MotionMode) {
  const animate = motion() === "full" && mode !== "off";
  const icon = modes.find((entry) => entry.value === mode)!.icon;
  const steps = mode === "full" ? 4 : mode === "reduced" ? 1 : 0;
  return (
    <view class="absolute inset-0 items-center justify-center">
      {Array.from({ length: steps + 1 }, (_, i) => {
        const n = steps - i;
        return (
          <view
            class="absolute rounded-[11px] overflow-hidden bg-surface flex-col"
            style={{
              width: "46%",
              height: 96,
              settle: "arrive",
              starting:
                animate && !n ? (mode === "full" ? { scale: 0.65, x: -52, y: 18, opacity: 0 } : { opacity: 0 }) : undefined,
              x: steps * 6 - n * 19,
              y: n * 6 - steps * 2,
              opacity: n ? 0.62 - n * 0.12 : 1,
              scale: 1 - n * 0.085,
              boxShadow: { y: 3, blur: 10, color: "#00000038" },
            }}
          >
            <view class="bg-hover h-[19px] px-2 justify-end items-center gap-1">
              <view class="size-1.5 bg-selected rounded-full" />
              <view class="size-1.5 bg-selected rounded-full" />
            </view>
            <view class="grow items-center justify-center">
              <Icon name={icon} size={34} />
            </view>
          </view>
        );
      })}
    </view>
  );
}

export function Motion({ compact = false }: { compact?: boolean }) {
  const selected = createMemo<MotionMode>(() =>
    !read("interface.enable-animations") ? "off" : read("seeing.reduced-motion") === "reduce" ? "reduced" : "full",
  );
  const choose = (mode: MotionMode) =>
    change(
      mode === "off"
        ? { "interface.enable-animations": false }
        : {
            "interface.enable-animations": true,
            "seeing.reduced-motion": mode === "reduced" ? "reduce" : "no-preference",
          },
    );
  return (
    <>
      {compact ? (
        <view class="px-2 pb-2.5 text-[15px] font-semibold" accessibility={{ role: "heading" }}>
          {t("settings-accessibility-motion")}
        </view>
      ) : (
        heading("settings-accessibility-motion")
      )}
      {compact
        ? optionTiles(modes, selected, choose, (value, active) => (
            <view class="items-center h-[46px] justify-center">
              {() => (
                <Icon
                  name={modes.find((item) => item.value === value)!.icon}
                  size={26}
                  color={active() ? colors.accent : colors.muted}
                />
              )}
            </view>
          ))
        : showcase(modes, selected, choose, motionSample)}
    </>
  );
}

function group(key: string) {
  return (
    <view class="mt-5 mb-2.5 h-8 items-center px-2 text-[15px] font-semibold" accessibility={{ role: "heading" }}>
      {t("settings-accessibility-" + key)}
    </view>
  );
}

function cursorControl() {
  const title = t("settings-accessibility-cursor-size");
  const choices = sizes.map(([id, key]) => ({ id, label: t("settings-cursors-size-" + key) }));
  const current = () => read<number>("interface.cursor-size");
  const pick = () => chooseOption<number>(title, choices, current, (id) => change({ "interface.cursor-size": id }));
  return (
    <view
      class="grow w-0 gap-3 px-3.5 py-2.5 items-center bg-raised rounded-[18px] hover:bg-hover"
      style={{ minHeight: 60, minWidth: 235, pressed: { background: colors.selected } }}
      onClick={pick}
      accessibility={{ role: "button", label: title }}
    >
      {tileIcon("mouse-pointer-2")}
      <view class="grow min-w-0 truncate text-sm">{title}</view>
      <view class="items-center rounded-[11px] bg-hover py-2 px-3 gap-2">
        <view class="text-sm">
          {() => choices.find(({ id }) => id === current())?.label ?? t("settings-taskbar-size-pixels", { size: current() })}
        </view>
        <Icon name="chevron-down" size={13} />
      </view>
    </view>
  );
}

function sliderCard(key: string, id: string, min: number, max: number, step: number, format: (n: number) => string) {
  const current = () => read<number>(key);
  const label = t(id);
  return (
    <view class="flex-col p-4 gap-2 rounded-[18px] bg-raised">
      <view class="text-[13px] text-muted">{label}</view>
      <view class="text-[22px] font-semibold tabular-nums">{() => format(current())}</view>
      <Slider
        label={label}
        current={current}
        apply={(n) => change({ [key]: n })}
        min={min}
        max={max}
        step={step}
        format={format}
      />
    </view>
  );
}

function Seeing() {
  return (
    <>
      {group("seeing")}
      <view class="flex-col gap-2">
        <view class="gap-2 flex-wrap">
          {computer().screenReader &&
            tile("access.screen-reader-enabled", "settings-accessibility-screen-reader", "audio-lines")}
          {tile("access.screen-magnifier-enabled", "settings-accessibility-zoom", "search")}
          {toggleTile(
            "settings-accessibility-large-text",
            "type",
            () => read<number>("interface.text-scaling-factor") > 1,
            (large) => change({ "interface.text-scaling-factor": large ? 1.25 : 1 }),
          )}
        </view>
        {() =>
          read("access.screen-magnifier-enabled") &&
          sliderCard("magnifier.mag-factor", "settings-accessibility-zoom-level", 1.25, 8, 0.25, (factor) =>
            t("settings-accessibility-zoom-factor", { factor }),
          )
        }
        <view class="gap-2 flex-wrap">
          {tile("seeing.high-contrast", "settings-accessibility-high-contrast", "eye")}
          {cursorControl()}
        </view>
      </view>
    </>
  );
}

function typing() {
  const title = t("settings-accessibility-typing-assist");
  const open = () =>
    setDialog(() => () => (
      <Dialog
        title={title}
        width={540}
        actions={<Button primary label={t("ui-dialog-done")} onClick={() => setDialog(null)} />}
        onClose={() => setDialog(null)}
      >
        <view class="flex-col">
          <TypingOptions />
        </view>
      </Dialog>
    ));
  const count = () => ["stickykeys", "slowkeys", "bouncekeys"].filter((id) => read("typing." + id + "-enable")).length;
  return (
    <view class="gap-2 flex-wrap">
      {tile("access.screen-keyboard-enabled", "settings-accessibility-osk", "keyboard")}
      {actionCard(
        "settings-accessibility-typing-assist",
        "text-select",
        open,
        <view class="text-sm truncate">{() => t("settings-accessibility-typing-assist-count", { count: count() })}</view>,
      )}
    </view>
  );
}

export function Accessibility() {
  const seconds = new Intl.NumberFormat(formats, {
    style: "unit",
    unit: "second",
    unitDisplay: "narrow",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <>
      <Motion compact />
      <Seeing />
      {group("typing")}
      {typing()}
      {group("pointing")}
      <view class="flex-col gap-2">
        <view class="flex-wrap gap-2">
          {tile("typing.mousekeys-enable", "settings-accessibility-mouse-keys", "mouse")}
          {tile("pointing.dwell-click-enabled", "settings-accessibility-dwell", "hourglass")}
          {tile("pointing.secondary-click-enabled", "settings-accessibility-hold", "square-mouse-pointer")}
        </view>
        {() =>
          read("pointing.dwell-click-enabled") &&
          sliderCard("pointing.dwell-time", "settings-accessibility-dwell-time", 0.2, 3, 0.1, seconds.format)
        }
        {() =>
          read("pointing.secondary-click-enabled") &&
          sliderCard("pointing.secondary-click-time", "settings-accessibility-hold-time", 0.5, 3, 0.1, seconds.format)
        }
        <view class="flex-wrap gap-2">
          {tile("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer", "move")}
          {tile("interface.locate-pointer", "settings-accessibility-locate-pointer", "scan-line")}
        </view>
      </view>
      {group("hearing")}
      <view class="flex-wrap gap-2">
        {tile("wm.visual-bell", "settings-accessibility-flash", "zap")}
        {() =>
          read("wm.visual-bell") && (
            <view class="grow rounded-[18px] bg-raised px-4 justify-center items-center">
              {options("wm.visual-bell-type", "settings-accessibility-flash-type", [
                ["frame-flash", "settings-accessibility-flash-window"],
                ["fullscreen-flash", "settings-accessibility-flash-screen"],
              ])}
            </view>
          )
        }
      </view>
    </>
  );
}
