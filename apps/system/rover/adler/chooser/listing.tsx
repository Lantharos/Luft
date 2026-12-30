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
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { colors, IconButton, Segmented, dialogOpen, sidebarOpen, t, textFocused } from "@luft/kontur";
import { Row, Tile } from "../listing/items.tsx";
import { fields, Head } from "../listing/fields.tsx";
import { grid as groupGrid } from "../listing/groups.ts";
import { EmptyState } from "../listing/empty.tsx";
import { label, fileOrder, type Browser, type Entry, type Place } from "../model.ts";
import { Art } from "../listing/art.tsx";
import { typeSelect } from "../navigation/type-select.ts";
import type { Folder } from "./main.tsx";
import { defaults, defaultView, gridSize } from "../navigation/preferences.ts";

const views = { list: "view-list", grid: "view-grid", columns: "columns-3" };
type Layout = keyof typeof views;
export function layout(folder: Accessor<Folder | undefined>, places: Place[]) {
  const saved = feed<Record<string, Layout>>("chooser.modes");
  const overrides = new Map<string, Layout>();
  const location = createMemo(() => folder()?.uri);
  const recent = createMemo(() => location() === "recent:///");
  const [mode, apply] = createSignal<Layout>("list");
  const view = createMemo(() => (recent() ? "list" : mode()));
  createEffect(() => {
    const uri = location();
    const modes = saved();
    if (!uri || recent()) return;
    untrack(() => {
      if (mode() === "columns") return;
      const { entries, path } = folder()!;
      apply(overrides.get(path) ?? modes?.[path] ?? defaultView(uri, entries, places));
    });
  });
  function setView(mode: Layout) {
    const path = folder()?.path;
    if (!path || recent()) return;
    overrides.set(path, mode);
    apply(mode);
  }
  const { grid, zoomKey, zoom } = gridSize();
  onKey((key) => {
    if (dialogOpen() || textFocused() || !(key.ctrl || key.logo)) return;
    if (key.key === "1") setView("list");
    if (key.key === "2") setView("grid");
    if (key.key === "3") setView("columns");
    if (view() === "grid") zoomKey(key.key);
  });
  const options = (Object.keys(views) as Layout[]).map((value) => [value, t("rover-view-" + value)] as const);
  const controls = () =>
    !recent() && (
      <Segmented
        label={t("rover-view")}
        current={view}
        options={options}
        icons={(value) => views[value]}
        choose={setView}
      />
    );
  return { view, grid, controls, order: fileOrder(recent), zoom };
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
  searching: Accessor<boolean>;
  clear: () => void;
  create: () => void;
  sections: Browser["sections"];
  order: ReturnType<typeof fileOrder>;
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
  const list = () => view() === "list";
  const [columnsShown, setFields] = createSignal(defaults);
  const layout = fields({ fields: columnsShown, setFields }, width, props.hidden, props.location);
  const groups = groupGrid({ files: rows, sections: parent ? () => null : props.sections, list }, columns, size);
  const limit = createMemo(() => Math.max(0, groups.height() - height()));
  const y = createMemo(() => Math.min(scroll(), limit()));
  createEffect(() => {
    rows();
    move(0);
  });
  createEffect(() => {
    const index = cursor();
    if (index < 0 || index >= rows().length || !height()) return;
    const start = groups.position(index).top,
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
              <view class="grow min-w-0 text-body font-semibold truncate">
                {() => {
                  const place = parent ?? props.folder()?.trail.at(-1);
                  return place ? label(place) : "/";
                }}
              </view>
              <view class="text-caption text-muted">{() => rows().length}</view>
            </view>
            <view class="h-px mx-2 mb-1.5 bg-line shrink-0" />
          </>
        )
      }
      {() => list() && <Head app={props.order} fields={layout} inset />}
      <view
        class="grow min-h-0 overflow-hidden flex-col"
        accessibility={{ role: "list", label: t("rover-pane-label") }}
        onLayout={(w, h) =>
          batch(() => {
            setWidth(w);
            setHeight(h);
          })
        }
        smoothScroll
        onScroll={(dy) => move(Math.min(limit(), Math.max(0, y() + dy)))}
      >
        {() =>
          !parent &&
          props.folder() &&
          !rows().length &&
          (props.searching() ? (
            <EmptyState
              icon="search"
              title={t("rover-empty-no-matches-title")}
              action={t("rover-empty-clear-search")}
              run={props.clear}
            />
          ) : props.location() === "recent:///" ? (
            <EmptyState icon="document-open-recent" title={t("rover-empty-recent-title")} />
          ) : props.folder()?.writable ? (
            <EmptyState
              icon="folder-open"
              title={t("rover-empty-folder-title")}
              action={t("rover-new-folder")}
              run={props.create}
            />
          ) : (
            <EmptyState icon="folder-open" title={t("rover-empty-folder-title")} />
          ))
        }
        <For each={() => groups.labels(y(), height())} by={(g) => g.key}>
          {(g) => (
            <view
              class="absolute w-full h-9 items-center px-2.5 gap-2 text-body"
              style={() => ({ settle: "follow", y: g().top - y() })}
            >
              <view class="font-semibold">{() => g().label}</view>
              <view class="text-muted">{() => g().count}</view>
            </view>
          )}
        </For>
        <For each={() => groups.visible(y(), height())} by={(row) => row.entry}>
          {(row) => {
            const entry = row().entry;
            const disabled = props.onlyFolders && !entry.directory;
            return (
              <view
                class="absolute items-center justify-center rounded-row hover:bg-hover"
                style={() => {
                  const w = width() / columns(),
                    point = groups.position(row().index),
                    tile = view() === "grid";
                  const active = parent ? entry.uri === props.location() : props.selected().has(entry.uri);
                  return {
                    width: w - (tile ? 6 : 0),
                    height: size() - (tile ? 6 : 0),
                    x: point.column * w + (tile ? 3 : 0),
                    settle: "follow",
                    y: point.top - y(),
                    background: active ? tone(colors.accent) + "33" : undefined,
                    opacity: disabled ? 0.45 : 1,
                  };
                }}
                onClick={() => (parent ? props.visit(entry.uri) : props.click(row().index))}
                accessibility={{ role: "listitem", label: entry.name }}
              >
                {() =>
                  view() === "grid" ? (
                    <Tile app={props} entry={entry} size={grid()} />
                  ) : list() ? (
                    <Row app={props} entry={entry} layout={layout} />
                  ) : (
                    <view class="w-full items-center gap-2.5 px-2.5">
                      <view class="size-[26px] shrink-0 items-center justify-center">
                        <Art app={props} entry={entry} size={18} height={26} />
                      </view>
                      <view class="grow min-w-0 text-body truncate-middle">{entry.name}</view>
                      {entry.directory && (
                        <IconButton
                          icon="go-next"
                          size={14}
                          label={t("rover-open")}
                          onClick={() => props.visit(entry.uri)}
                        />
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
