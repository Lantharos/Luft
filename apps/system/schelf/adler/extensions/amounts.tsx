import type { Accessor } from "@lantharos/adler";
import { formats, percent, Slider, Stepper } from "@luft/kontur";
import type { Extension, PageItem, PageSection } from "../../../settings/adler/shared/types";
import { preview } from "../store/data.ts";
import { row } from "./rows.tsx";

/** The numbers on a page as they stand now, by setting or by what a slider does. */
export interface Amounts {
  setting: (key: string) => number;
  slider: (action: string) => number;
}

function* sliders(items: PageItem[]): Iterable<Extract<PageItem, { type: "slider" }>> {
  for (const item of items) {
    if (item.type === "slider") yield item;
    if (item.type === "group") yield* sliders(item.items);
    if (item.type === "page") for (const section of item.sections) yield* sliders(section.items);
  }
}

export function amountsOf(extension: Accessor<Extension | undefined>, page: Accessor<PageSection[]>): Amounts {
  return {
    setting: (key) => Number(extension()?.settings.find((setting) => setting.key === key)?.value),
    slider: (action) => {
      for (const { items } of page()) for (const item of sliders(items)) if (item.action === action) return item.value;
      return NaN;
    },
  };
}

/** What a page is made of apart from its numbers, so that moving a slider doesn’t rebuild it. */
export const frameOf = (parts: unknown) =>
  JSON.stringify(parts, (_, part) => (typeof part?.value === "number" ? { ...part, value: null } : part));

/** A step that crosses a range in about a hundred, whole where the range asks for it. */
function stepOf(min: number, max: number) {
  const rough = (max - min) / 100;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Number(([5, 2, 1].find((count) => count * power <= rough * 1.001)! * power).toPrecision(1));
  const whole = Number.isInteger(min) && Number.isInteger(max) && max - min >= 20;
  return whole ? Math.max(1, step) : step;
}

interface AmountProps {
  title: string;
  value: Accessor<number>;
  min: number | null;
  max: number | null;
  step: number | null;
  unit: string | null;
  set: (value: number) => void;
}

/** A slider between two ends, or steps up and down when one of them is open. */
export function Amount({ title, value, min, max, step, unit, set }: AmountProps) {
  const number = (amount: number) => amount.toLocaleString(formats) + (unit ?? "");
  if (min === null || max === null || max <= min) {
    const by = step ?? (Number.isInteger(value()) ? 1 : 0.1);
    return row(
      title,
      preview() ? (
        <view class="text-body text-muted tabular-nums">{() => number(value())}</view>
      ) : (
        <Stepper
          label={title}
          current={value}
          apply={set}
          min={min ?? -Infinity}
          max={max ?? Infinity}
          step={by}
          format={number}
        />
      ),
    );
  }
  const format = (amount: number) => (unit === "percent" ? percent((amount - min) / (max - min)) : number(amount));
  return (
    <view class="flex-col px-3 pt-2.5 pb-1 gap-0.5">
      <view class="items-center gap-3">
        <view class="grow min-w-0">{title}</view>
        <view class="text-body text-muted tabular-nums">{() => format(value())}</view>
      </view>
      <Slider
        label={title}
        current={value}
        apply={set}
        min={min}
        max={max}
        step={step ?? stepOf(min, max)}
        format={format}
        disabled={() => !!preview()}
      />
    </view>
  );
}
