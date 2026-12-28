import { createMemo, motion } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { adjust, change, heading, read } from "../controls";
import { showcase, tile, toggleTile } from "./choices";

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
                <Icon name="mouse-pointer-2" size={12 + size * 0.3} />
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

export function Motion() {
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
      {heading("settings-accessibility-motion")}
      {showcase(modes, selected, choose, motionSample)}
    </>
  );
}

export function Seeing() {
  return (
    <>
      {heading("settings-accessibility-seeing")}
      <view class="flex-col gap-2">
        <view class="gap-2" style={{ wrap: true }}>
          {tile("access.screen-reader-enabled", "settings-accessibility-screen-reader", "audio-lines")}
          {tile("access.screen-magnifier-enabled", "settings-accessibility-zoom", "search")}
        </view>
        {() =>
          read("access.screen-magnifier-enabled") &&
          adjust("magnifier.mag-factor", "settings-accessibility-zoom-level", 1.25, 8, 0.25, (factor) =>
            t("settings-accessibility-zoom-factor", { factor }),
          )
        }
        <view class="gap-2" style={{ wrap: true }}>
          {toggleTile(
            "settings-accessibility-large-text",
            "type",
            () => read<number>("interface.text-scaling-factor") > 1,
            (large) => change({ "interface.text-scaling-factor": large ? 1.25 : 1 }),
          )}
          {tile("seeing.high-contrast", "settings-accessibility-high-contrast", "eye")}
        </view>
      </view>
      <CursorSize />
    </>
  );
}
