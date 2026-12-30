import type { Color } from "@lantharos/adler";
import { colors, Section, Sections } from "../index.ts";

const swatches = ["accent", "surface", "popup", "recess", "control", "selected", "danger", "warning"] as const;

const swatch = (name: string, color: Color) => (
  <view class="flex-col gap-2 w-[104px]">
    <view class="h-14 rounded-[12px]" style={{ background: color, borderWidth: 1, borderColor: colors.line }} />
    <view class="text-[13px] text-muted text-center">{name}</view>
  </view>
);

export function Palette() {
  return (
    <Sections>
      <Section title="Colors">
        <view class="flex-wrap gap-3 px-4">{swatches.map((name) => swatch(name, colors[name]))}</view>
      </Section>
      <Section title="Text">
        <view class="flex-col gap-3 px-4">
          <view class="text-[25px] font-semibold">Page title</view>
          <view class="text-[19px] font-semibold">Dialog title</view>
          <view class="text-[15px] font-semibold">Section heading</view>
          <view class="text-[15px] font-medium">Row label</view>
          <view class="text-sm">Control and body text</view>
          <view class="text-[13px] text-muted">Detail</view>
        </view>
      </Section>
    </Sections>
  );
}
