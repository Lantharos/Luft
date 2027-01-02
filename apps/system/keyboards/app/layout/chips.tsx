import type { Accessor } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";

interface ChipsProps<T> {
  label: string;
  options: readonly (readonly [T, string])[];
  current: Accessor<T>;
  choose: (value: T) => void;
}

/** A few choices by name, as many on a line as fit. */
export function Chips<T extends string>({ label, options, current, choose }: ChipsProps<T>) {
  return (
    <view class="flex-wrap gap-1" focusGroup accessibility={{ role: "group", label }}>
      {options.map(([value, name]) => (
        <view
          class="h-8 px-3 items-center rounded-full text-body font-medium"
          style={() =>
            current() === value
              ? { background: colors.accent, color: colors.accentText }
              : { hover: { background: colors.hover }, pressed: { background: colors.selected } }
          }
          accessibility={() => ({ role: "radio", label: name, checked: current() === value })}
          onClick={() => choose(value)}
        >
          {name}
        </view>
      ))}
    </view>
  );
}
