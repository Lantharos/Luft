import { tw, type Color } from "@lantharos/adler";
import { colors, RichText, Section, Sections, Selectable } from "../index.ts";

const swatches = ["accent", "surface", "popup", "recess", "control", "selected", "danger", "warning"] as const;

const swatch = (name: string, color: Color) => (
  <view class="flex-col gap-2 w-[104px]">
    <view class="h-14 rounded-row" style={{ background: color, borderWidth: 1, borderColor: colors.line }} />
    <view class="text-caption text-muted text-center">{name}</view>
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
          <view class="text-page font-semibold">Page title</view>
          <view class="text-title font-semibold">Dialog title</view>
          <view class="text-label font-semibold">Section heading</view>
          <view class="text-label font-medium">Row label</view>
          <view class="text-body">Control and body text</view>
          <view class="text-caption text-muted">Detail</view>
        </view>
      </Section>
      <Section title="Selectable text">
        <view class="flex-col px-4" style={{ maxWidth: 560 }}>
          <Selectable style={tw("gap-2 text-body")}>
            <RichText
              parts={[
                { text: "Faster search", strong: true },
                { text: " in large folders, with " },
                { text: "the same", emphasis: true },
                { text: " results. Read " },
                { text: "how it works", href: "https://docs.luft.computer" },
                { text: " or " },
                { text: "what else changed", href: "https://luft.computer" },
                { text: "." },
              ]}
            />
            <RichText parts={[{ text: "Run " }, { text: "luft update", code: true }, { text: " to get it now." }]} />
            <view>Drag across these lines, or press twice for a word and three times for a line.</view>
          </Selectable>
        </view>
      </Section>
    </Sections>
  );
}
