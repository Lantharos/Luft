import type { Accessor, Child } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { Meter } from "../controls/meter.tsx";
import { colors } from "../theme/colors.ts";

interface FigureTileProps {
  label: string;
  icon?: string;
  /** What the tile is about, short enough to read at a glance. */
  value: Child;
  detail?: Child;
  /** How full it is, between 0 and 1. */
  fraction?: Accessor<number>;
  /** Whether that’s too little. */
  low?: Accessor<boolean>;
}

/** A number worth knowing, such as how full a battery is. */
export function FigureTile({ label, icon, value, detail, fraction, low }: FigureTileProps) {
  return (
    <view class="grow flex-col justify-between gap-1.5 px-4 pt-3 pb-3.5 rounded-group bg-raised">
      <view class="items-center gap-2.5" style={{ minHeight: 20 }}>
        <view class="grow min-w-0 text-body font-medium truncate">{label}</view>
        {icon && <Icon name={icon} size={17} color={colors.muted} />}
      </view>
      <view class="flex-col">
        <view class="text-page font-semibold tabular-nums truncate">{value}</view>
        {detail && <view class="text-caption text-muted">{detail}</view>}
      </view>
      {fraction && (
        <view class="items-center pt-1">
          <Meter label={label} fraction={fraction} low={low} />
        </view>
      )}
    </view>
  );
}
