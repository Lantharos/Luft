import { textScale } from "@lantharos/adler";
import { IconButton, t, percentPoints } from "@luft/porcelain";
import { change, read, row } from "./controls";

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
