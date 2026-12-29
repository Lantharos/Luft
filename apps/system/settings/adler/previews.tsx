import { createMemo, textScale } from "@lantharos/adler";
import { IconButton, t, formats, percentPoints } from "@luft/porcelain";
import { sample } from "./visual/samples";
import { change, read, row } from "./controls";

export const faces = {
  monument: { sample: 47, family: "Open Runde", weight: 600, height: 30, tracking: -0.035 },
  centered: { sample: 34, family: "Open Runde", weight: 600, height: 20, tracking: -0.04 },
  stacked: { sample: 32, family: "Open Runde", weight: 700, height: 26, tracking: -0.03 },
  serif: { sample: 36, family: "Noto Serif", weight: 300, height: 21, tracking: -0.025 },
  heavy: { sample: 36, family: "Noto Sans", weight: 900, height: 20, tracking: -0.05 },
  thin: { sample: 38, family: "Noto Sans", weight: 100, height: 22, tracking: -0.03 },
};

type Face = keyof typeof faces;

export function ClockStyles() {
  const now = new Date();
  const time = createMemo(() =>
    new Intl.DateTimeFormat(formats, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
    })
      .formatToParts(now)
      .filter((part) => part.type === "hour" || part.type === "minute")
      .map((part) => part.value),
  );
  const date = new Intl.DateTimeFormat(formats, { weekday: "short", month: "short", day: "numeric" }).format(now);
  const above = createMemo(() => read("luft.lock-screen-date") === "above");
  const dateLine = () => <view class="text-white text-[12px] font-medium">{date}</view>;
  const names = Object.keys(faces) as Face[];
  return (
    <view class="flex-col gap-3 mb-3" accessibility={{ role: "group", label: t("settings-lock-style") }}>
      {[0, 3].map((start) => (
        <view class="gap-3">
          {names.slice(start, start + 3).map((face) =>
            sample(
              "luft.lock-screen-clock",
              face,
              "settings-lock-" + face,
              158,
              <view class="absolute inset-0 flex-col bg-black/35 items-center justify-center">
                {() => above() && dateLine()}
                <view
                  class="text-white text-center tabular-nums"
                  style={{
                    fontSize: faces[face].sample,
                    fontFamily: faces[face].family,
                    fontWeight: faces[face].weight,
                    textShadow: { y: 1, blur: 4, color: "#00000055" },
                  }}
                >
                  {() => time().join(face === "stacked" ? "\n" : ":")}
                </view>
                {() => !above() && dateLine()}
              </view>,
            ),
          )}
        </view>
      ))}
    </view>
  );
}

export const textSize = () => Math.round(read<number>("interface.text-scaling-factor") * 100);

export function TextSize() {
  const label = t("settings-appearance-text-size");
  const adjust = (delta: number) =>
    change({ "interface.text-scaling-factor": Math.min(160, Math.max(80, textSize() + delta)) / 100 });
  return (
    <view class="flex-col">
      <view class="items-center justify-center flex-col gap-2 py-8">
        <view class="font-semibold text-center" style={() => ({ fontSize: (68 * textSize()) / 100 / textScale() })}>
          Aa
        </view>
        <view class="text-text text-center" style={() => ({ fontSize: (16 * textSize()) / 100 / textScale() })}>
          {t("settings-fonts-sample")}
        </view>
      </view>
      {row(
        label,
        <view class="items-center gap-2">
          <IconButton
            icon="minus"
            label={t("settings-datetime-decrease", { label })}
            disabled={() => textSize() <= 80}
            onClick={() => adjust(-5)}
          />
          <view class="text-text text-center tabular-nums w-[70px]">{() => percentPoints(textSize())}</view>
          <IconButton
            icon="plus"
            label={t("settings-datetime-increase", { label })}
            disabled={() => textSize() >= 160}
            onClick={() => adjust(5)}
          />
        </view>,
      )}
    </view>
  );
}
