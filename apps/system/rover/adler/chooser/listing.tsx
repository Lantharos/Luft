import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  feed,
  For,
  onKey,
  post,
  tone,
  type Accessor,
} from "@lantharos/adler";
import { colors, IconButton, dialogOpen, sidebarOpen, t, textFocused } from "@luft/porcelain";
import { Art } from "../art.tsx";
import type { Entry, Place } from "../model.ts";
import { typeSelect } from "../navigation/type-select.ts";
import type { Folder } from "./main.tsx";
import { gridSize } from "../navigation/preferences.ts";

const views = { grid: "view-grid", list: "view-list", columns: "columns-3" };
type Layout = keyof typeof views;
export function layout() {
  const [view, setView] = createSignal<Layout>("list");
  const { grid, zoomKey } = gridSize();
  onKey((key) => {
    if (dialogOpen() || textFocused() || !(key.ctrl || key.logo)) return;
    if (key.key === "1") setView("list");
    if (key.key === "2") setView("grid");
    if (key.key === "3") setView("columns");
    if (view() === "grid") zoomKey(key.key);
  });
  const controls = (Object.keys(views) as Layout[]).map((name) => (
    <IconButton
      icon={views[name]}
      label={t("rover-view-" + name)}
      selected={() => view() === name}
      onClick={() => setView(name)}
    />
  ));
  return { view, grid, controls };
}

type ListingProps = {
  folder: Accessor<Folder | undefined>;
  rows: Accessor<Entry[]>;
  location: Accessor<string | undefined>;
  places: Accessor<Place[]>;
  view: Accessor<Layout>;
  grid: Accessor<number>;
  hidden: Accessor<boolean>;
  onlyFolders: boolean;
  cursor: Accessor<number>;
  selected: Accessor<Set<string>>;
  click: (i: number) => void;
  pick: (i: number, ctrl?: boolean, shift?: boolean) => void;
  visit: (uri: string) => void;
  up: () => void;
  preview: () => void;
  empty: Accessor<string>;
};

export function Listing(props: ListingProps) {
  const siblings = feed<[string, Entry[]]>("chooser.parent");
  const parent = createMemo(() => (props.view() === "columns" ? props.folder()?.parent : null));
  createEffect(() => {
    if (parent()) post("chooser", { action: "parent" });
  });
  const adjacent = createMemo(() => {
    const result = siblings();
    return result && result[0] === parent()?.uri ? result[1].filter((e) => props.hidden() || !e.hidden) : [];
  });
  return (
    <view class="grow min-h-0 mx-3">
      {() =>
        parent() && (
          <>
            <Pane
              {...props}
              rows={adjacent}
              parent={parent()!}
              cursor={() => adjacent().findIndex((e) => e.uri === props.location())}
            />
            <view class="w-px bg-line" />
          </>
        )
      }
      <Pane {...props} />
    </view>
  );
}

function Pane(props: ListingProps & { parent?: Place }) {
  const { rows, view, cursor, grid, parent } = props;
  const [width, setWidth] = createSignal(0),
    [height, setHeight] = createSignal(0);
  const [scroll, move] = createSignal(0);
  const columns = createMemo(() => (view() === "grid" ? Math.max(1, Math.round(width() / (grid() + 72))) : 1));
  const size = createMemo(() => (view() === "grid" ? grid() + 64 : view() === "list" ? 40 : 35));
  const limit = createMemo(() => Math.max(0, Math.ceil(rows().length / columns()) * size() - height()));
  const y = createMemo(() => Math.min(scroll(), limit()));
  const top = (index: number) => Math.floor(index / columns()) * size();
  const first = createMemo(() => Math.floor(y() / size()) * columns());
  const last = createMemo(() => Math.ceil((y() + height()) / size()) * columns());
  createEffect(() => {
    rows();
    move(0);
  });
  createEffect(() => {
    const index = cursor();
    if (index < 0 || !height()) return;
    const start = top(index),
      floor = start + size() - height();
    move((at) => Math.max(0, Math.min(start, Math.max(at, floor))));
  });
  if (!parent) {
    const type = typeSelect(rows, cursor, props.pick);
    onKey((key) => {
      if (dialogOpen() || textFocused() || sidebarOpen() || key.alt || key.ctrl || key.logo || !rows().length) return;
      if (type(key)) return;
      const at = cursor(),
        entry = rows()[at];
      const go = (index: number) => props.pick(Math.min(rows().length - 1, Math.max(0, index)), false, key.shift);
      const page = Math.max(1, Math.floor(height() / size())) * columns();
      switch (key.key) {
        case "space":
          if (!key.repeat) props.preview();
          return;
        case "Home":
          return go(0);
        case "End":
          return go(rows().length - 1);
        case "Prior":
          return go(at - page);
        case "Next":
          return go(at + page);
        case "Up":
          return go(at - columns());
        case "Down":
          return go(at < 0 ? 0 : at + columns());
        case "Left":
          return view() === "grid" ? go(at - 1) : props.up();
        case "Right":
          if (view() === "grid") go(at + 1);
          else if (entry?.directory) props.visit(entry.uri);
      }
    });
  }
  return (
    <view class="flex-col grow w-0 min-h-0 px-2">
      {() =>
        view() === "columns" && (
          <>
            <view class="h-8 px-2 items-center gap-2">
              <view class="grow min-w-0 text-sm font-semibold truncate">
                {() => (parent ?? props.folder()?.trail.at(-1))?.name || "/"}
              </view>
              <view class="text-[13px] text-muted">{() => rows().length}</view>
            </view>
            <view class="h-px mx-2 mb-1.5 bg-line shrink-0" />
          </>
        )
      }
      <view
        class="grow min-h-0 overflow-hidden flex-col"
        accessibility={{ role: "list", label: t("rover-pane-label") }}
        onLayout={(w, h) =>
          batch(() => {
            setWidth(w);
            setHeight(h);
          })
        }
        onScroll={(dy) => move(Math.min(limit(), Math.max(0, y() + dy)))}
      >
        {() =>
          !parent && !rows().length && <view class="grow items-center justify-center text-muted">{props.empty}</view>
        }
        <For
          each={() =>
            rows()
              .slice(first(), last())
              .map((entry, i) => ({ entry, i: first() + i }))
          }
          by={(row) => row.entry}
        >
          {(row) => {
            const entry = row().entry;
            const disabled = props.onlyFolders && !entry.directory;
            return (
              <view
                class="absolute items-center justify-center rounded-[11px] hover:bg-hover"
                style={() => {
                  const w = width() / columns(),
                    i = row().i,
                    tile = view() === "grid";
                  const active = parent ? entry.uri === props.location() : props.selected().has(entry.uri);
                  return {
                    width: w - (tile ? 6 : 0),
                    height: size() - (tile ? 6 : 0),
                    x: (i % columns()) * w + (tile ? 3 : 0),
                    y: top(i) - y(),
                    background: active ? tone(colors.accent) + "33" : undefined,
                    opacity: disabled ? 0.45 : 1,
                  };
                }}
                onClick={() => (parent ? props.visit(entry.uri) : props.click(row().i))}
                accessibility={{ role: "listitem", label: entry.name }}
              >
                {() =>
                  view() === "grid" ? (
                    <view class="w-full flex-col px-1.5 items-center gap-1.5">
                      <view class="w-full justify-center items-center" style={{ height: grid() + 6 }}>
                        <Art app={props} entry={entry} size={grid() * 0.9} height={grid() + 6} />
                      </view>
                      <view class="text-sm w-full truncate text-center">{entry.name}</view>
                    </view>
                  ) : (
                    <view class="w-full items-center gap-2 px-2">
                      <view class="size-[26px] shrink-0 items-center justify-center">
                        <Art app={props} entry={entry} size={view() === "columns" ? 18 : 21} height={26} />
                      </view>
                      <view class="grow min-w-0 text-sm truncate">{entry.name}</view>
                      {view() === "list" && (
                        <>
                          {() => width() > 440 && <view class="text-muted text-[13px]">{entry.modified}</view>}
                          <view class="text-muted text-[13px] w-[82px] text-right">{entry.size}</view>
                        </>
                      )}
                      {entry.directory ? (
                        <IconButton
                          icon="go-next"
                          size={14}
                          label={t("rover-open")}
                          onClick={() => props.visit(entry.uri)}
                        />
                      ) : (
                        view() === "list" && <view class="w-[33px]" />
                      )}
                    </view>
                  )
                }
              </view>
            );
          }}
        </For>
      </view>
    </view>
  );
}
