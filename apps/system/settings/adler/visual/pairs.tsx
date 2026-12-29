import type { Child } from "@lantharos/adler";

export function Pairs({ children }: { children: Child[] }) {
  const items = children.flatMap((item) => (Array.isArray(item) ? item : [item])).filter(Boolean);
  return (
    <view class="flex-col gap-2">
      {Array.from({ length: Math.ceil(items.length / 2) }, (_, index) => (
        <view class="gap-2 flex-wrap">{items.slice(index * 2, index * 2 + 2)}</view>
      ))}
    </view>
  );
}
