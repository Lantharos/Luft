import { createSignal, textScale, type Child } from "@lantharos/adler";

const SIDE_BY_SIDE = 560;

/** What’s known about the part that’s looked at, with what can be done about it beside it. */
export function Stage({ children, facets, share = "52%" }: { children: Child; facets?: Child; share?: `${number}%` }) {
  const [width, resize] = createSignal(0);
  const beside = () => width() >= SIDE_BY_SIDE * textScale();
  return (
    <view
      class="rounded-group bg-raised p-1.5 gap-1.5"
      style={() => ({ direction: beside() ? "row" : "column", minHeight: 176 })}
      onLayout={resize}
    >
      <view class="flex-col justify-center min-w-0 px-4 py-4" style={() => (beside() ? { grow: 1, width: 0 } : {})}>
        {children}
      </view>
      {facets && (
        <view class="flex-col gap-1.5" style={() => (beside() ? { width: share } : {})}>
          {facets}
        </view>
      )}
    </view>
  );
}
