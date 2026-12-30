import { createSignal, textScale, type Child } from "@lantharos/adler";

const SIDE_BY_SIDE = 480;

/** A drawing of what a page is about, beside the settings that change it. */
export function Showcase({ picture, children }: { picture: Child; children: Child }) {
  const [width, resize] = createSignal(0);
  const beside = () => width() >= SIDE_BY_SIDE * textScale();
  return (
    <view
      class="rounded-group bg-raised p-1.5 gap-1.5"
      style={() => ({ direction: beside() ? "row" : "column" })}
      onLayout={resize}
    >
      <view
        class="shrink-0 items-center justify-center rounded-row bg-surface overflow-hidden"
        style={() => ({ width: beside() ? "42%" : "100%", minHeight: 164 })}
      >
        {picture}
      </view>
      <view class="grow min-w-0 flex-col justify-center">{children}</view>
    </view>
  );
}
