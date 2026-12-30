import type { Accessor } from "@lantharos/adler";
import { t } from "../theme/locale.ts";
import { IconButton } from "./iconButton.tsx";

interface StepperProps {
  label: string;
  current: Accessor<number>;
  apply: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}

export function Stepper({ label, current, apply, min, max, step = 1, format = String }: StepperProps) {
  const by = (amount: number) => apply(Math.min(max, Math.max(min, Number((current() + amount).toFixed(5)))));
  return (
    <view
      class="shrink-0 h-9 p-0.5 items-center rounded-full bg-control"
      focusGroup
      accessibility={() => ({ role: "group", label, value: format(current()) })}
    >
      <IconButton icon="minus" size={14} label={t("ui-stepper-less")} disabled={() => current() <= min} onClick={() => by(-step)} />
      <view class="justify-center text-body font-medium tabular-nums" style={{ minWidth: 44 }}>
        {() => format(current())}
      </view>
      <IconButton icon="plus" size={14} label={t("ui-stepper-more")} disabled={() => current() >= max} onClick={() => by(step)} />
    </view>
  );
}
