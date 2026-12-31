import { createSignal, type Accessor, type Child } from "@lantharos/adler";
import { colors, Icon, washOf } from "@luft/kontur";
import type { Item } from "../catalog.ts";
import { installedRecord } from "../management/launcher.ts";
import { cover, path, picture, tint } from "../store/pictures.ts";
import { Columns } from "./columns.tsx";

export interface ListingProps {
  items: Accessor<Item[]>;
  show: (item: Item) => void;
}
interface ItemProps {
  item: Item;
  show: (item: Item) => void;
}

export const saying = ({ name, summary }: Item) => (summary && summary.trim() !== name ? summary.trim() : "");

export function Artwork({ item, size }: { item: Item; size: number }) {
  const src = path(item.icon ?? "");
  return (
    <view style={{ width: size, height: size, shrink: 0 }}>
      {() =>
        src() ? (
          <image style={{ width: size, height: size, shrink: 0 }} src={src} fit="contain" />
        ) : (
          <Icon
            name={
              item.kind === "extension"
                ? "puzzle"
                : item.record?.startsWith("system/") || item.origin === "fedora"
                  ? "package"
                  : "application-x-executable"
            }
            size={size}
            color={colors.soft}
          />
        )
      }
    </view>
  );
}

/** The colours of a tile that takes after an app’s icon. */
export function washed(item: Item) {
  const hue = item.icon ? tint(item.icon) : () => null;
  return () => {
    const found = hue();
    const { rest, hover, pressed } =
      found === null ? { rest: colors.raised, hover: colors.hover, pressed: colors.selected } : washOf(found);
    return { background: rest, hover: { background: hover }, pressed: { background: pressed } };
  };
}

export function Installed({ item }: { item: Item }) {
  return () => installedRecord(item) && <Icon name="check" size={17} color={colors.accent} />;
}

/** An app’s icon with its name and what it says about itself. */
export function Heading({ item, size = 44, children }: { item: Item; size?: number; children?: Child }) {
  return (
    <view class="items-center gap-3">
      <Artwork item={item} size={size} />
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-label font-medium truncate">{item.name}</view>
        {saying(item) && <view class="text-caption text-muted truncate">{saying(item)}</view>}
      </view>
      {children}
    </view>
  );
}

interface RowProps extends ItemProps {
  rank?: Accessor<number>;
  caption?: string;
}

function Listed({ item, show, rank, caption = saying(item) }: RowProps) {
  return (
    <view
      class="items-center gap-3 px-2.5 py-2 rounded-row hover:bg-hover active:bg-selected"
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      {rank && <view class="w-6 shrink-0 text-right text-label text-muted tabular-nums">{rank}</view>}
      <Artwork item={item} size={46} />
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-label font-medium truncate">{item.name}</view>
        {caption && <view class="text-caption text-muted truncate">{caption}</view>}
      </view>
      <Installed item={item} />
    </view>
  );
}

/** Many apps at once, in columns. The first one has the place `from` when they’re ranked. */
export function Products({
  items,
  show,
  from,
  caption,
}: ListingProps & { from?: number; caption?: (item: Item) => string }) {
  const placed = () => items().map((item, index) => ({ item, place: (from ?? 0) + index }));
  return (
    <view style={{ margin: [0, -4, 0, -4] }}>
      <view class="grow min-w-0 flex-col">
        <Columns items={placed} by={({ item }) => item.id} most={3} narrowest={250} gap={4}>
          {(entry) => {
            const { item } = entry();
            return (
              <Listed
                item={item}
                show={show}
                rank={from === undefined ? undefined : () => entry().place}
                caption={caption?.(item)}
              />
            );
          }}
        </Columns>
      </view>
    </view>
  );
}

function Leading({ item, show, rank }: RowProps) {
  const wash = washed(item);
  return (
    <view
      class="grow flex-col items-start px-5 pt-5 pb-4 rounded-group"
      style={wash}
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <Artwork item={item} size={92} />
      <view class="w-full items-center gap-2 mt-4">
        <view class="grow min-w-0 font-semibold truncate" style={{ fontSize: 18 }}>
          {item.name}
        </view>
        <Installed item={item} />
      </view>
      {saying(item) && (
        <view class="w-full text-caption truncate" style={{ color: colors.soft }}>
          {saying(item)}
        </view>
      )}
      {rank && (
        <view
          class="absolute text-title font-semibold tabular-nums"
          style={{ inset: [18, 20, null, null], color: colors.soft }}
        >
          {rank}
        </view>
      )}
    </view>
  );
}

/** The first few apps of a page, each in the colour of its icon. */
export function Leads({ items, show, ranked }: ListingProps & { ranked?: boolean }) {
  const placed = () => items().map((item, index) => ({ item, place: index + 1 }));
  return (
    <Columns items={placed} by={({ item }) => item.id} most={3} narrowest={210}>
      {(entry) => <Leading item={entry().item} show={show} rank={ranked ? () => entry().place : undefined} />}
    </Columns>
  );
}

/** Where a screenshot of a whole desktop shows what it’s about, and how close to look. */
const views: Record<string, [x: number, y: number, zoom: number]> = {
  Focus: [0.9, 0.86, 2.9],
  NowPlaying: [0.86, 1, 3],
  Soundscapes: [0.85, 0.28, 2.1],
  Strays: [1, 0.9, 3.2],
  Visualizer: [0.5, 1, 1.5],
};

function Pictured({ item, show }: ItemProps) {
  const wash = washed(item);
  const shot = () => cover(item);
  return (
    <view
      class="grow flex-col rounded-group overflow-hidden bg-raised hover:bg-hover active:bg-selected"
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <view
        class="h-[150px] items-center justify-center overflow-hidden"
        style={() => ({ background: wash().background })}
      >
        {() => {
          const url = shot();
          return url ? (
            <Closeup url={url} view={views[item.id.split(".").at(-1)!]} />
          ) : (
            <Artwork item={item} size={76} />
          );
        }}
      </view>
      <view class="flex-col px-4 py-3.5">
        <Heading item={item}>
          <Installed item={item} />
        </Heading>
      </view>
    </view>
  );
}

function Closeup({ url, view: [x, y, zoom] = [0.5, 0.5, 1] }: { url: string; view?: [number, number, number] }) {
  const [room, resize] = createSignal<[width: number, height: number]>([0, 0]);
  const shot = picture(url);
  return (
    <view class="absolute inset-0" onLayout={(width, height) => resize([width, height])}>
      {() => {
        const [width, height] = room();
        const loaded = shot();
        if (!width || !loaded?.size) return null;
        const scale = Math.max(width / loaded.size[0], height / loaded.size[1]) * zoom;
        const [wide, tall] = [loaded.size[0] * scale, loaded.size[1] * scale];
        const start = (at: number, whole: number, shown: number) =>
          Math.min(0, Math.max(shown - whole, shown / 2 - at * whole));
        return (
          <image
            class="absolute"
            style={{ inset: [start(y, tall, height), null, null, start(x, wide, width)], width: wide, height: tall }}
            src={loaded.path}
            fit="cover"
          />
        );
      }}
    </view>
  );
}

/** Things best shown by a picture of them at work. */
export function Pictures({ items, show }: ListingProps) {
  return (
    <Columns items={items} by={(item) => item.id} most={3} narrowest={230}>
      {(item) => <Pictured item={item()} show={show} />}
    </Columns>
  );
}
