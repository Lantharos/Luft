import { textScale } from "@lantharos/adler";
import { percentPoints, Sections, SliderTile, Spread, t } from "@lantharos/kontur";
import { toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { Fonts } from "./fonts";

export const textSize = () => Math.round(read("interface.text-scaling-factor") * 100);

export function TextPage() {
  const scaled = (size: number) => (size * textSize()) / 100 / textScale();
  return (
    <Sections>
      <Spread share={0.56}>
        <view
          class="grow items-center justify-center flex-col gap-2 py-6 px-5 rounded-group bg-raised"
          style={{ minHeight: 230 }}
        >
          <view class="font-semibold" style={() => ({ fontSize: scaled(68) })}>
            Aa
          </view>
          <view class="text-center" style={() => ({ fontSize: scaled(16) })}>
            {t("settings-fonts-sample")}
          </view>
        </view>
        <SliderTile
          big
          label={t("settings-appearance-text-size")}
          value={textSize}
          onChange={(size) => change({ "interface.text-scaling-factor": size / 100 })}
          min={80}
          max={160}
          step={5}
          format={percentPoints}
        />
        {toggleTile("seeing.high-contrast", "settings-accessibility-high-contrast", "eye")}
      </Spread>
      <Fonts />
    </Sections>
  );
}
