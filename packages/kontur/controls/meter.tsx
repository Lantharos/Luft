import type { Accessor } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { percent } from "../theme/locale.ts";

export function Meter({
  label,
  fraction,
  low,
}: {
  label: string;
  fraction: Accessor<number>;
  low?: Accessor<boolean>;
}) {
  const filled = () => Math.min(1, Math.max(0, fraction()));
  return (
    <view
      class="grow shrink-0 h-1.5 rounded-full bg-selected"
      accessibility={() => ({ role: "progress", label, value: percent(filled()) })}
    >
      <view
        class="h-full rounded-full"
        style={() => ({ width: `${filled() * 100}%`, background: low?.() ? colors.dangerFill : colors.accent })}
      />
    </view>
  );
}
