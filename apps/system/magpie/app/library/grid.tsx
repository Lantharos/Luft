import { createSignal, untrack, type Accessor, type Child } from "@lantharos/adler";
import { createSelection, List, type ListProps } from "@lantharos/kontur";
import { seen } from "../shell/viewer.ts";

/** Where the list starts, so that what its cells show lines up with everything else. */
const MARGIN = 8;
const GAP = 6;
/** The space around what a cell shows. */
export const PAD = 8;

interface GridProps<T> extends Pick<ListProps<T, string>, "label" | "lead" | "empty" | "menu" | "item"> {
  items: Accessor<readonly T[]>;
  by: (item: T) => string;
  name: (item: T) => string;
  open: (item: T) => void;
  /** How wide a cell would like to be. */
  wide: number;
  /** How tall a cell is for what fits beside each other in it. */
  tall: (width: number) => number;
  /** Where the grid was left, to come back to. */
  place: { offset: number };
  children: (item: Accessor<T>, width: Accessor<number>) => Child;
}

/** Things that all look alike, side by side. */
export function Grid<T>({ items, by, name, open, wide, tall, place, children, ...list }: GridProps<T>) {
  const [width, resize] = createSignal(0);
  const selection = createSelection(items, by, { multiple: false });
  const left = untrack(seen);
  if (left) selection.select(left.path);
  const columns = (width: number) => Math.max(2, Math.round(width / wide));
  const inside = () => Math.max(1, (width() - 2 * MARGIN) / columns(width() - 2 * MARGIN) - GAP - 2 * PAD);
  return (
    <view class="grow min-h-0" onLayout={(width) => resize(width)}>
      <List<T, string>
        {...list}
        main
        items={items}
        selection={selection}
        margin={MARGIN}
        columns={columns}
        rowHeight={() => tall(inside()) + GAP + 2 * PAD}
        name={name}
        openOnClick
        onOpen={open}
        start={() => place.offset}
        onOffset={(offset) => (place.offset = offset)}
      >
        {(item) => (
          <view class="size-full flex-col gap-2" style={{ padding: [PAD, PAD, PAD, PAD] }}>
            {children(item, inside)}
          </view>
        )}
      </List>
    </view>
  );
}
