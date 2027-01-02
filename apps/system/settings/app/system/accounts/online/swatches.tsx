import type { Accessor } from "@lantharos/adler";
import { Icon, t } from "@lantharos/kontur";
import { NAMED } from "./calendar";

interface SwatchesProps {
  /** Offered as well when it isn’t one of the usual colors. */
  own: string;
  current: Accessor<string>;
  choose: (color: string) => void;
}

export function Swatches({ own, current, choose }: SwatchesProps) {
  const usual = NAMED.some(({ color }) => color === own);
  const choices = usual ? NAMED : [...NAMED, { color: own, name: "settings-calendars-color-own" } as const];
  const label = t("settings-calendars-color");
  return (
    <view class="flex-col gap-2">
      <view class="text-body font-medium">{label}</view>
      <view class="gap-2" focusGroup accessibility={{ role: "group", label }}>
        {choices.map(({ color, name }) => (
          <view
            class="size-8 rounded-full items-center justify-center"
            style={{ background: color, hover: { opacity: 0.85 } }}
            onClick={() => choose(color)}
            accessibility={() => ({ role: "radio", label: t(name), checked: current() === color })}
          >
            {() => current() === color && <Icon name="check" size={16} color="#ffffff" />}
          </view>
        ))}
      </view>
    </view>
  );
}
