import {
  createEffect,
  createMemo,
  createSignal,
  feed,
  onKey,
  post,
  untrack,
  type Accessor,
  type Key,
} from "@lantharos/adler";
import { Button, dialogOpen, Empty, List, Segmented, sidebarOpen, t, textFocused, type Selection } from "@luft/kontur";
import { fields, Head } from "../listing/fields.tsx";
import { Grid } from "../listing/grid.tsx";
import { Row } from "../listing/items.tsx";
import { fileOrder, type Browser, type Entry, type Place, type View } from "../model.ts";
import { Column, columnRow, Siblings } from "../navigation/columns.tsx";
import { defaults, defaultView, gridSize } from "../navigation/preferences.ts";
import type { Folder } from "./main.tsx";

const MARGIN = 20;
const views = { list: "view-list", grid: "view-grid", columns: "columns-3" };

export function layout(folder: Accessor<Folder | undefined>, places: Place[]) {
  const saved = feed<Record<string, View>>("chooser.modes");
  const overrides = new Map<string, View>();
  const location = createMemo(() => folder()?.uri);
  const recent = createMemo(() => location() === "recent:///");
  const [mode, apply] = createSignal<View>("list");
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
  function setView(mode: View) {
    const path = folder()?.path;
    if (!path || recent()) return;
    overrides.set(path, mode);
    apply(mode);
  }
  const sizing = gridSize();
  onKey((key) => {
    if (dialogOpen() || textFocused() || !(key.ctrl || key.logo)) return;
    if (key.key === "1") setView("list");
    if (key.key === "2") setView("grid");
    if (key.key === "3") setView("columns");
    if (view() === "grid") sizing.zoomKey(key.key);
  });
  const options = (Object.keys(views) as View[]).map((value) => [value, t("rover-view-" + value)] as const);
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
  return { view, sizing, controls, order: fileOrder(recent) };
}

interface ListingProps {
  folder: Accessor<Folder | undefined>;
  rows: Accessor<Entry[]>;
  location: Accessor<string | undefined>;
  places: Accessor<Place[]>;
  view: Accessor<View>;
  sizing: ReturnType<typeof gridSize>;
  hidden: Accessor<boolean>;
  allows: (entry: Entry) => boolean;
  selection: Selection<Entry, string>;
  open: (entry: Entry) => void;
  visit: (uri: string) => void;
  up: () => void;
  preview: () => void;
  searching: Accessor<boolean>;
  clear: () => void;
  create: () => void;
  sections: Browser["sections"];
  order: ReturnType<typeof fileOrder>;
}

export function Listing(props: ListingProps) {
  const { folder, rows, location, view, hidden, allows, selection, open, visit, up, preview, sections } = props;
  const [width, resize] = createSignal(0);
  const [columnsShown, setFields] = createSignal(defaults);
  const room = () => Math.max(0, width() - 2 * MARGIN);
  const layout = fields({ fields: columnsShown, setFields }, room, hidden, location);
  const app = { places: props.places };

  function empty() {
    if (!folder()) return;
    if (props.searching())
      return (
        <Empty
          icon="search"
          title={t("rover-empty-no-matches-title")}
          action={<Button label={t("rover-empty-clear-search")} onClick={props.clear} />}
        />
      );
    if (location() === "recent:///") return <Empty icon="document-open-recent" title={t("rover-empty-recent-title")} />;
    return (
      <Empty
        icon="folder-open"
        title={t("rover-empty-folder-title")}
        action={folder()!.writable && <Button label={t("rover-new-folder")} onClick={props.create} />}
      />
    );
  }
  function keys({ key, repeat, alt, ctrl, logo }: Key) {
    if (sidebarOpen() || alt || ctrl || logo) return;
    const entry = selection.items().at(-1);
    if (key === "space" && !repeat) preview();
    else if (key === "Left" && view() !== "grid") up();
    else if (key === "Right" && view() !== "grid" && entry?.directory) visit(entry.uri);
    else return;
    return true;
  }
  const shared = {
    label: t("rover-pane-label"),
    items: rows,
    selection,
    name: ({ name }: Entry) => name,
    onOpen: open,
    main: true,
    location: rows,
    faded: (entry: Entry) => !allows(entry),
    onKey: keys,
    empty,
  };
  function Columns() {
    const siblings = feed<[string, Entry[]]>("chooser.parent");
    const parent = createMemo(() => folder()?.parent);
    createEffect(() => {
      if (parent()) post("chooser", { action: "parent" });
    });
    const adjacent = createMemo(() => {
      const result = siblings();
      return result && result[0] === parent()?.uri ? result[1].filter((entry) => hidden() || !entry.hidden) : [];
    });
    return (
      <view class="grow min-h-0">
        {() =>
          parent() && (
            <>
              <Column folder={() => parent()!} count={() => adjacent().length}>
                <Siblings app={app} items={adjacent} location={location} open={({ uri }) => visit(uri)} />
              </Column>
              <view class="w-px my-2 bg-line" />
            </>
          )
        }
        {() => {
          const here = folder()?.trail.at(-1);
          return (
            here && (
              <Column folder={() => here} count={() => rows().length}>
                <List {...shared} rowHeight={36} margin={10} openOnClick={(entry) => entry.directory && !allows(entry)}>
                  {columnRow(app)}
                </List>
              </Column>
            )
          );
        }}
      </view>
    );
  }

  return (
    <view class="flex-col grow min-h-0 min-w-0" onLayout={resize}>
      {() => {
        if (view() === "columns") return <Columns />;
        if (view() === "grid") return <Grid {...shared} app={app} sizing={props.sizing} sections={sections} />;
        return (
          <>
            <Head app={props.order} fields={layout} />
            <List {...shared} sections={sections} rowHeight={40}>
              {(item) => () => <Row app={app} entry={item()} layout={layout} />}
            </List>
          </>
        );
      }}
    </view>
  );
}
