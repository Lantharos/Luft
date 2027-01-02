import type { Accessor, Child } from "@lantharos/adler";
import { colors, Icon, Meter, type IconName } from "@lantharos/kontur";
import type { Destination } from "../pages";
import { tint, type Tint } from "../shared/tints";

export interface CardProps {
  id: Destination;
  icon: IconName;
  plate: Tint;
  title: string;
  detail?: string;
  /** How full or loud it is. */
  level?: Accessor<number>;
  /** Fills the card. */
  picture?: string | null;
  large?: boolean;
  onClick: () => void;
  children?: Child;
}

/** How one part of this computer is doing, which opens its page. */
export function Card({ icon, plate, title, detail, level, picture, large, onClick, children }: CardProps) {
  return (
    <view
      class="group flex-col grow rounded-group bg-raised hover:bg-hover overflow-hidden p-4 gap-3"
      style={{ pressed: { opacity: 0.84 }, minHeight: large ? 252 : 128 }}
      onClick={onClick}
      accessibility={{ role: "button", label: title }}
    >
      {picture && (
        <image class="absolute inset-0 w-full h-full rounded-group group-hover:opacity-90" src={picture} fit="cover" />
      )}
      <view class="size-8 shrink-0 items-center justify-center rounded-small" style={{ background: tint(plate) }}>
        <Icon name={icon} size={19} color="#ffffff" />
      </view>
      {children ?? <view class="grow" />}
      <view class="flex-col gap-px" style={picture ? { textShadow: { y: 1, blur: 6, color: "#00000099" } } : undefined}>
        {level && (
          <view class="pb-2">
            <Meter label={title} fraction={level} />
          </view>
        )}
        <view class="truncate text-label font-semibold" style={{ color: picture ? "#ffffff" : colors.text }}>
          {title}
        </view>
        {detail && (
          <view class="truncate text-caption" style={{ color: picture ? "#ffffffde" : colors.muted }}>
            {detail}
          </view>
        )}
      </view>
    </view>
  );
}
