import { createMemo, type Style } from "@lantharos/adler";
import { colors, IconButton, language, t } from "@luft/porcelain";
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
  const selected = createMemo(() => read("luft.lock-screen-clock"));
  const names = Object.keys(faces) as Face[];
  return (
    <view class="flex-col gap-3 mb-3" accessibility={{ role: "group", label: t("settings-lock-style") }}>
      {[0, 3].map((start) => (
        <view class="gap-3">
          {names.slice(start, start + 3).map((face) => {
            const label = t("settings-lock-" + face);
            return (
              <view
                class="w-0 grow h-[133px] flex-col items-center rounded-[16px] border-[2px] pb-3 bg-raised hover:bg-hover"
                style={() => ({ borderColor: selected() === face ? colors.accent : "#00000000" })}
                accessibility={() => ({ role: "button", label, checked: selected() === face })}
                onClick={() => change({ "luft.lock-screen-clock": face })}
              >
                <view class="grow items-center justify-center">
                  <view class="text-text text-center tabular-nums" style={faces[face]}>
                    {() => time().join(face === "stacked" ? "\n" : ":")}
                  </view>
                </view>
                <view class="text-muted text-sm font-medium">{label}</view>
              </view>
            );
          })}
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
      <view class="items-center justify-center h-36">
        <view class="text-text text-[22px] font-medium text-center">{t("settings-fonts-sample")}</view>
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
