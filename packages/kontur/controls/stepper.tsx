import type { Accessor } from "@lantharos/adler";
import { t } from "../theme/locale.ts";
import { IconButton } from "./iconButton.tsx";

export interface StepperProps {
  label: string;
  current: Accessor<number>;
  apply: (value: number) => void;
  min?: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  /** Goes on from the last value to the first, as on a clock. */
  around?: boolean;
}

export function Stepper({ label, current, apply, min = 0, max, step = 1, format = String, around }: StepperProps) {
  const by = (amount: number) => {
    const next = Number((current() + amount).toFixed(5));
    if (around && (next < min || next > max)) apply(next < min ? max : min);
    else apply(Math.min(max, Math.max(min, next)));
  };
  return (
    <view
      class="shrink-0 h-9 p-0.5 items-center rounded-full bg-control"
      focusGroup
      accessibility={() => ({ role: "group", label, value: format(current()) })}
    >
      <IconButton
        icon="minus"
        size={14}
        label={t("ui-stepper-less")}
        disabled={() => !around && current() <= min}
        onClick={() => by(-step)}
      />
      <view class="justify-center text-body font-medium tabular-nums" style={{ minWidth: 44 }}>
        {() => format(current())}
      </view>
      <IconButton
        icon="plus"
        size={14}
        label={t("ui-stepper-more")}
        disabled={() => !around && current() >= max}
        onClick={() => by(step)}
      />
    </view>
  );
}
