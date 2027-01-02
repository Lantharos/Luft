import type { Child } from "@lantharos/adler";
import { Spinner } from "@lantharos/kontur";

interface BarProps {
  text?: string;
  /** Whether something is going on that the text is about. */
  working?: boolean;
  children?: Child;
}

/** What there is to say and do about the piece that’s picked, in one line. */
export function Bar({ text, working, children }: BarProps) {
  return (
    <view class="grow items-center gap-5 pl-3.5 pr-2.5 pt-2 pb-2.5" style={{ minHeight: 54 }}>
      {text && (
        <view class="grow shrink-0 items-center gap-2.5">
          {working && <Spinner size={15} />}
          <view class="text-body tabular-nums">{text}</view>
        </view>
      )}
      <view class="shrink-0 items-center gap-2">{children}</view>
    </view>
  );
}
