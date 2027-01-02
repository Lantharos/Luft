import type { Child } from "@lantharos/adler";
import { IconButton } from "@lantharos/kontur";

interface HeaderProps {
  /** A drawing of what the page is about, as it stands now. */
  picture?: Child;
  /** Puts the picture at the end instead. */
  mirrored?: boolean;
  title: Child;
  detail?: Child;
  /** Says what changing the title does, when it can change. */
  rename?: { label: string; run: () => void } | false;
  /** What there is to do about it, at the end. */
  action?: Child;
}

/** Who or what a page is about, and how it stands. */
export function Header({ picture, mirrored, title, detail, rename, action }: HeaderProps) {
  return (
    <view class="w-full items-center gap-5 px-3 py-2">
      {!mirrored && picture}
      <view class="grow w-0 flex-wrap items-center gap-3">
        <view class="grow w-0 flex-col gap-1" style={{ minWidth: 210 }}>
          <view class="items-center gap-1.5">
            <view class="min-w-0 text-page font-semibold">{title}</view>
            {rename && <IconButton icon="pen-line" label={rename.label} onClick={rename.run} />}
          </view>
          {() => {
            const text = typeof detail === "function" ? detail() : detail;
            return text && <view class="text-body text-muted">{text}</view>;
          }}
        </view>
        {action && <view class="shrink-0 items-center gap-2">{action}</view>}
      </view>
      {mirrored && picture}
    </view>
  );
}
