import { textScale } from "@lantharos/adler";
import { Group, percentPoints, Sections, StepperRow, t } from "@luft/kontur";
import { change, read, toggle } from "../shared/controls";
import { Fonts } from "./fonts";

export const textSize = () => Math.round(read<number>("interface.text-scaling-factor") * 100);

export function TextPage() {
  const scaled = (size: number) => (size * textSize()) / 100 / textScale();
  return (
    <Sections>
      <view class="items-center justify-center flex-col gap-2 py-8 px-5 rounded-group bg-raised">
        <view class="font-semibold" style={() => ({ fontSize: scaled(68) })}>
          Aa
        </view>
        <view class="text-center" style={() => ({ fontSize: scaled(16) })}>
          {t("settings-fonts-sample")}
        </view>
      </view>
      <Group>
        <StepperRow
          label={t("settings-appearance-text-size")}
          current={textSize}
          apply={(size) => change({ "interface.text-scaling-factor": size / 100 })}
          min={80}
          max={160}
          step={5}
          format={percentPoints}
        />
        {toggle("seeing.high-contrast", "settings-accessibility-high-contrast")}
      </Group>
      <Fonts />
    </Sections>
  );
}
