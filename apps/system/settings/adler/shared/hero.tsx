import type { Accessor, Child } from "@lantharos/adler";
import { Icon } from "@luft/kontur";
import { activeTint, tint, type Tint } from "./tints";

interface HeroProps {
  icon: string | Accessor<string>;
  title: Child;
  detail?: Child;
  /** The colour behind the icon, which is the page’s own unless it means something else. */
  plate?: Tint;
  /** What there is to do about it, at the end. */
  action?: Child;
  children?: Child;
}

/** What a page is about, and how it stands. */
export function Hero({ icon, title, detail, plate, action, children }: HeroProps) {
  return (
    <view class="flex-col gap-5 p-5 rounded-group bg-raised">
      <view class="items-center gap-4">
        <view
          class="size-[52px] shrink-0 items-center justify-center rounded-group"
          style={() => ({ background: tint(plate ?? activeTint()) })}
        >
          {() => <Icon name={typeof icon === "function" ? icon() : icon} size={27} color="#ffffff" />}
        </view>
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="text-title font-semibold truncate">{title}</view>
          {() => {
            const text = typeof detail === "function" ? detail() : detail;
            return text && <view class="text-body text-muted">{text}</view>;
          }}
        </view>
        {action}
      </view>
      {children}
    </view>
  );
}
