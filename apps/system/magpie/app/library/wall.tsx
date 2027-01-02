import { untrack, type Accessor, type Child } from "@lantharos/adler";
import { colors, createSelection, enter, Icon, List, type ListProps } from "@lantharos/kontur";
import { changeLooks, looks, type Item } from "../commands.ts";
import { fileItems } from "../shell/files.ts";
import { uriOf } from "../shell/kinds.ts";
import { seen, view } from "../shell/viewer.ts";
import { clock } from "../playback/clock.ts";
import { largeThumbnail } from "./thumbnails.ts";

const MARGIN = 16;
/** What a picture is taken for while nobody knows its shape. */
const PLAIN = 4 / 3;
/** Panoramas and long receipts don't take a whole row, or next to nothing of one. */
const [NARROWEST, WIDEST] = [0.5, 3];
const [SMALLEST, LARGEST, STEP] = [110, 380, 1.2];

/** A picture that fills its place. */
export function Photo({ item, children }: { item: Accessor<Item>; children?: Child }) {
  return (
    <view class="size-full bg-raised">
      {() => {
        const look = largeThumbnail(item());
        return () => {
          const src = look();
          if (src) return <image class="size-full" src={src} style={{ radius: 8, ...enter(0, 0, 1, 180) }} />;
          if (src === undefined) return;
          return (
            <view class="size-full items-center justify-center">
              <Icon name={item().kind === "video" ? "film" : "image"} size={26} color={colors.muted} />
            </view>
          );
        };
      }}
      {children}
    </view>
  );
}

/** Marks a film among photos. */
export function Filmed({ seconds }: { seconds?: () => number | null | undefined }) {
  return (
    <view
      class="absolute items-center gap-1 px-2 py-0.5 rounded-full text-caption font-semibold tabular-nums"
      style={{ inset: [null, 7, 7, null], background: "#000000a8", color: "#ffffff" }}
    >
      <Icon name="play" size={10} color="#ffffff" />
      {() => {
        const long = seconds?.();
        return long ? clock(long) : undefined;
      }}
    </view>
  );
}

interface WallProps<T extends Item> extends Pick<ListProps<T, string>, "sections" | "lead" | "empty" | "location"> {
  label: string;
  items: Accessor<readonly T[]>;
  shape: (item: T) => readonly [number, number] | null | undefined;
  /** Where the wall was left, to come back to. */
  place: { offset: number };
}

/** Pictures in their own shapes, with the rows reaching both edges. */
export function Wall<T extends Item>({ items, shape, place, ...list }: WallProps<T>) {
  const selection = createSelection(items, ({ path }) => path, { multiple: false });
  const left = untrack(seen);
  if (left) selection.select(left.path);
  const ratio = (item: T) => {
    const size = shape(item);
    return Math.min(WIDEST, Math.max(NARROWEST, size ? size[0] / size[1] : PLAIN));
  };
  return (
    <List<T, string>
      {...list}
      main
      items={items}
      selection={selection}
      margin={MARGIN}
      rowHeight={() => looks().wall}
      columns={() => 1}
      wall={{ height: () => looks().wall, shape: ratio, covers: () => true }}
      name={({ name }) => name}
      openOnClick
      onOpen={(item) => view(item, items)}
      onZoom={(by) => {
        const wall = Math.round(Math.min(LARGEST, Math.max(SMALLEST, looks().wall * STEP ** by)));
        void changeLooks({ ...looks(), wall });
      }}
      menu={([item]) => (item ? [fileItems(item)] : [])}
      item={(item) => ({ givesFiles: () => ({ uris: [uriOf(item.path)] }) })}
      start={() => place.offset}
      onOffset={(offset) => (place.offset = offset)}
    >
      {(item) => <Photo item={item}>{() => item().kind === "video" && <Filmed />}</Photo>}
    </List>
  );
}
