import { createMemo, createSignal, For, textScale, type Accessor, type Child } from "@lantharos/adler";

interface ColumnsProps<T> {
  items: Accessor<readonly T[]>;
  by: (item: T) => string;
  children: (item: Accessor<T>) => Child;
  most: number;
  narrowest: number;
  gap?: number;
  /** How many rows to show at most. */
  rows?: number;
}

/** Lines items up in equal columns, and keeps the ones that stay when the items change. */
export function Columns<T>({ items, by, children, most, narrowest, gap = 12, rows }: ColumnsProps<T>) {
  const [width, resize] = createSignal(0);
  const count = createMemo(() => {
    const fitting = Math.floor((width() + gap) / (narrowest * textScale() + gap));
    return Math.max(1, Math.min(most, fitting));
  });
  const cell = () => Math.max(0, Math.floor(((width() - gap * (count() - 1)) / count()) * 100) / 100);
  return (
    <view class="flex-wrap" style={{ gap }} onLayout={(span) => resize(span)}>
      <For each={() => (rows ? items().slice(0, rows * count()) : items())} by={by}>
        {(item) => (
          <view class="flex-col shrink-0" style={() => ({ width: cell() })}>
            {children(item)}
          </view>
        )}
      </For>
    </view>
  );
}
