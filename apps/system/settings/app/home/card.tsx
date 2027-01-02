import type { Accessor, Child } from "@lantharos/adler";
import { Icon, Meter, type IconName } from "@lantharos/kontur";
import type { Page } from "../commands";
import { tint, type Tint } from "../shared/tints";

export interface CardProps {
  id: Page;
  icon: IconName;
  plate: Tint;
  title: string;
  detail?: string;
  /** How full or loud it is. */
  level?: Accessor<number>;
  large?: boolean;
  onClick: () => void;
  children?: Child;
}

/** How one part of this computer is doing, which opens its page. */
export function Card({ icon, plate, title, detail, level, large, onClick, children }: CardProps) {
  return (
    <view
      class="flex-col grow rounded-group bg-raised hover:bg-hover overflow-hidden p-4 gap-3"
      style={{ pressed: { opacity: 0.84 }, minHeight: large ? 252 : 128 }}
      onClick={onClick}
      accessibility={{ role: "button", label: title }}
    >
      <view class="size-8 shrink-0 items-center justify-center rounded-small" style={{ background: tint(plate) }}>
        <Icon name={icon} size={19} color="#ffffff" />
      </view>
      {children ?? <view class="grow" />}
      <view class="flex-col gap-px">
        {level && (
          <view class="pb-2">
            <Meter label={title} fraction={level} />
          </view>
        )}
        <view class="truncate text-label font-semibold">{title}</view>
        {detail && <view class="truncate text-caption text-muted">{detail}</view>}
      </view>
    </view>
  );
}
