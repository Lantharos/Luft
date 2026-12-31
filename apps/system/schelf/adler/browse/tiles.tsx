import { createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { colors, createTooltip, Icon, washOf } from "@luft/kontur";
import type { Item } from "../catalog.ts";
import { launcher } from "../management/launcher.ts";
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
  const here = createMemo(() => {
    const { record, ready } = launcher(item);
    return !!record || ready;
  });
  return () => here() && <Icon name="check" size={17} color={colors.accent} />;
}

interface AppTileProps extends ItemProps {
  rank?: Accessor<number>;
  /** Gives it more room, and says what the app does instead of leaving that for a tooltip. */
  large?: boolean;
}

function AppTile({ item, show, rank, large }: AppTileProps) {
  const wash = washed(item);
  const says = saying(item);
  const { hover, tooltip } = createTooltip(says);
  return (
    <view
      class="grow flex-col rounded-group"
      style={() => ({ ...wash(), padding: large ? [20, 20, 16, 20] : [14, 14, 12, 14] })}
      accessibility={{ role: "button", label: item.name }}
      onHover={!large && says ? hover : undefined}
      onClick={() => show(item)}
    >
      <Artwork item={item} size={large ? 92 : 60} />
      <view class="items-center gap-2" style={{ margin: [large ? 16 : 12, 0, 0, 0] }}>
        <view class="grow min-w-0 truncate" style={{ fontSize: large ? 18 : 14, fontWeight: large ? 600 : 500 }}>
          {item.name}
        </view>
        <Installed item={item} />
      </view>
      {large && says && (
        <view class="text-caption truncate" style={{ color: colors.soft }}>
          {says}
        </view>
      )}
      {rank && (
        <view
          class="absolute font-semibold tabular-nums"
          style={{
            inset: large ? [18, 20, null, null] : [12, 14, null, null],
            fontSize: large ? 18 : 14,
            color: colors.soft,
          }}
        >
          {rank}
        </view>
      )}
      {!large && tooltip}
    </view>
  );
}

interface ProductsProps extends ListingProps {
  /** The place of the first one, when they’re ranked. */
  from?: number;
  large?: boolean;
  /** How many rows to show, when it’s only a glimpse. */
  rows?: number;
}

/** Apps side by side, each in the colour of its icon. */
export function Products({ items, show, from, large, rows }: ProductsProps) {
  const placed = () => items().map((item, index) => ({ item, place: (from ?? 0) + index }));
  return (
    <Columns items={placed} by={({ item }) => item.id} most={large ? 3 : 5} narrowest={large ? 210 : 140} rows={rows}>
      {(entry) => (
        <AppTile
          item={entry().item}
          show={show}
          rank={from === undefined ? undefined : () => entry().place}
          large={large}
        />
      )}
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
      <view class="items-center gap-3 px-4 py-3.5">
        <Artwork item={item} size={44} />
        <view class="flex-col grow min-w-0 gap-0.5">
          <view class="text-label font-medium truncate">{item.name}</view>
          {saying(item) && <view class="text-caption text-muted truncate">{saying(item)}</view>}
        </view>
        <Installed item={item} />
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
