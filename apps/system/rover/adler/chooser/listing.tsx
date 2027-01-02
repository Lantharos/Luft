import { createMemo, createSignal, onKey, type Accessor, type Key } from "@lantharos/adler";
import {
  Button,
  dialogOpen,
  Empty,
  List,
  Loading,
  Segmented,
  sidebarOpen,
  t,
  textFocused,
  type Selection,
} from "@lantharos/kontur";
import type { Listings } from "../folder/listings.ts";
import { fields, Head } from "../listing/fields.tsx";
import { Grid } from "../listing/grid.tsx";
import { Row } from "../listing/items.tsx";
import type { fileOrder, Browser, Entry, Place, View } from "../model.ts";
import { ColumnStrip, columnRow } from "../navigation/columns.tsx";
import { preferences, type Arranged } from "../navigation/preferences.ts";
import type { Folder } from "./main.tsx";

const MARGIN = 20;
const views = { list: "view-list", grid: "view-grid", columns: "columns-3" } as const;

/** How the folder is shown, which it has in common with Rover’s windows. */
export function layout(app: Omit<Arranged, "mode" | "show" | "special">) {
  const recent = createMemo(() => app.location() === "recent:///");
  const [mode, show] = createSignal<View>("list");
  const view = createMemo(() => (recent() ? "list" : mode()));
  const arranged = preferences({ ...app, mode, show, special: recent });
  onKey((key) => {
    if (dialogOpen() || textFocused() || !(key.ctrl || key.logo)) return;
    if (key.key === "1") arranged.view("list");
    if (key.key === "2") arranged.view("grid");
    if (key.key === "3") arranged.view("columns");
    if (view() === "grid") arranged.zoomKey(key.key);
  });
  const options = (Object.keys(views) as View[]).map((value) => [value, t("rover-view-" + value)] as const);
  const controls = () =>
    !recent() && (
      <Segmented
        label={t("rover-view")}
        value={view}
        options={options}
        icons={(value) => views[value]}
        onChange={arranged.view}
      />
    );
  return { arranged, view, controls };
}

interface ListingProps {
  folder: Accessor<Folder | undefined>;
  listings: Listings;
  loaded: Accessor<boolean>;
  arrange: (entries: Entry[]) => Entry[];
  reveal: (folder: string, uri: string) => void;
  rows: Accessor<Entry[]>;
  location: Accessor<string | undefined>;
  places: Accessor<Place[]>;
  view: Accessor<View>;
  arranged: ReturnType<typeof preferences>;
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
  const room = () => Math.max(0, width() - 2 * MARGIN);
  const layout = fields(props.arranged, room, hidden, location);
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
    location,
    faded: (entry: Entry) => !allows(entry),
    onKey: keys,
    empty,
  };
  const waiting = () => <Loading label={t("rover-pane-label")} />;
  const ahead = () => {
    const [entry, ...others] = selection.items();
    if (entry?.directory && !others.length) return entry;
  };

  return (
    <view class="flex-col grow min-h-0 min-w-0" onLayout={resize}>
      {() => {
        if (view() === "columns")
          return (
            <ColumnStrip
              app={app}
              listings={props.listings}
              path={() => folder()?.trail ?? []}
              ahead={ahead}
              arrange={props.arrange}
              open={visit}
              reveal={props.reveal}
              count={() => rows().length}
            >
              {() =>
                props.loaded() ? (
                  <List {...shared} rowHeight={36} margin={10}>
                    {columnRow(app)}
                  </List>
                ) : (
                  waiting()
                )
              }
            </ColumnStrip>
          );
        if (!props.loaded()) return waiting();
        if (view() === "grid") return <Grid {...shared} app={app} sizing={props.arranged} sections={sections} />;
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
