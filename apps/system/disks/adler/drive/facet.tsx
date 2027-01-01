import type { Child } from "@lantharos/adler";
import { colors, Icon } from "@luft/kontur";

interface FacetProps {
  label: string;
  icon?: string;
  value?: string;
  /** A drawing of what it opens, above its name. */
  picture?: Child;
  trailing?: Child;
  onClick: () => void;
}

/** One thing to do with the partition that’s looked at. */
export function Facet({ label, icon, value, picture, trailing, onClick }: FacetProps) {
  return (
    <view
      class="grow flex-col rounded-row bg-surface overflow-hidden"
      style={{ hover: { background: colors.recess }, pressed: { background: colors.recess } }}
      accessibility={{ role: "button", label, value }}
      onClick={onClick}
    >
      {picture && (
        <view class="grow items-stretch" style={{ minHeight: 84 }}>
          {picture}
        </view>
      )}
      <view class="items-center gap-2.5 px-3.5 py-2.5" style={{ minHeight: 50, grow: picture ? 0 : 1 }}>
        {icon && <Icon name={icon} size={17} color={colors.muted} />}
        <view class="grow min-w-0 flex-col">
          <view class="text-body font-medium truncate">{label}</view>
          {value && <view class="text-caption text-muted truncate">{value}</view>}
        </view>
        {trailing ?? <Icon name="chevron-right" size={13} color={colors.muted} />}
      </view>
    </view>
  );
}
