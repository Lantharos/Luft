import { createMemo, textScale, type Style } from "@lantharos/adler";
import { IconButton, language, t } from "@luft/porcelain";
import { sample } from "./visual/samples";
import { change, read, row } from "./controls";

const faces = {
  monument: { fontSize: 47, fontWeight: 600 },
  centered: { fontSize: 34, fontWeight: 600 },
  stacked: { fontSize: 32, fontWeight: 700 },
  serif: { fontSize: 36, fontWeight: 300, fontFamily: "Noto Serif" },
  heavy: { fontSize: 36, fontWeight: 900, fontFamily: "Noto Sans" },
  thin: { fontSize: 38, fontWeight: 100, fontFamily: "Noto Sans" },
} satisfies Record<string, Style>;

type Face = keyof typeof faces;

export function ClockStyles() {
  const now = new Date();
  const time = createMemo(() =>
    new Intl.DateTimeFormat(language, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
    })
      .formatToParts(now)
      .filter((part) => part.type === "hour" || part.type === "minute")
      .map((part) => part.value),
  );
  const date = new Intl.DateTimeFormat(language, { weekday: "short", month: "short", day: "numeric" }).format(now);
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
                  style={{ ...faces[face], textShadow: { y: 1, blur: 4, color: "#00000055" } }}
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
          <view class="text-text text-center tabular-nums w-[70px]">{() => textSize() + "%"}</view>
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
