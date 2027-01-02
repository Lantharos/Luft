import { createMemo, createSignal, type Key } from "@lantharos/adler";
import { List, Loading, t } from "@lantharos/kontur";
import type { Entry } from "./commands.ts";
import { Recents } from "./home/recents.tsx";
import { EmptyFolder } from "./listing/empty.tsx";
import { fields, Head } from "./listing/fields.tsx";
import { Grid } from "./listing/grid.tsx";
import { Row } from "./listing/items.tsx";
import { TrashDrives } from "./listing/trash.tsx";
import { fileMenu, folderMenu, openSeveral } from "./menus/files.ts";
import type { Browser } from "./model.ts";
import type { Tabs } from "./navigation/tabs.tsx";

const MARGIN = 20;

/** What every view of a folder has in common. */
export function listing(app: Browser, tabs: Tabs) {
  const free = (entry: Entry) => entry.directory && !entry.locked && !app.inTrash();
  return {
    label: t("rover-pane-label"),
    items: app.files,
    selection: app.selection,
    name: ({ name }: Entry) => name,
    onOpen: app.activate,
    onOpenSeveral: (entries: Entry[]) => openSeveral(app, tabs, entries),
    menu: (entries: Entry[]) => (entries.length ? fileMenu(app, tabs, entries) : folderMenu(app)),
    main: true,
    location: () => [
      app.location(),
      app.landing(),
      app.trashRoot(),
      app.query(),
      app.hidden(),
      app.descending(),
      app.sort(),
      app.groupBy(),
    ],
    start: app.land,
    onOffset: app.scrolled,
    faded: (entry: Entry) => app.cutItems().has(entry.uri),
    item: (entry: Entry) => ({
      onMiddleClick: free(entry) ? () => tabs.add(entry) : undefined,
      onFiles: free(entry) ? app.dropTarget(entry.uri, () => app.visit(entry.uri)) : undefined,
      givesFiles: app.inTrash() ? undefined : () => ({ uris: app.dragging(entry) }),
    }),
    onFiles: app.dropTarget(),
    empty: () => <EmptyFolder app={app} />,
  };
}

export function Files({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const [width, resize] = createSignal(0);
  const list = createMemo(() => app.view() === "list");
  const home = createMemo(() => app.home() && !app.query());
  const showHead = createMemo(() => list() && app.files().length > 0);
  const layout = fields(tabs, () => Math.max(0, width() - 2 * MARGIN), app.hidden, app.location);
  const shared = { ...listing(app, tabs), sections: app.sections, onKey };

  function onKey({ key, repeat, alt, ctrl, logo }: Key) {
    if (alt || ctrl || logo) return;
    const entry = app.selected();
    if (key === "space" && !repeat) app.inspect(true);
    else if (key === "BackSpace" || (key === "Left" && list())) app.up();
    else if (key === "Right" && list() && entry?.directory) app.activate(entry);
    else return;
    return true;
  }

  return (
    <view class="flex-col grow min-w-0 w-0 pt-2" onLayout={resize}>
      {() => app.trashRoots().length > 1 && <TrashDrives app={app} />}
      {() => showHead() && <Head app={app} fields={layout} />}
      {() => {
        if (!app.loaded()) return <Loading label={t("rover-pane-label")} />;
        if (list())
          return (
            <List {...shared} rowHeight={40}>
              {(item) => () => <Row app={app} entry={item()} layout={layout} />}
            </List>
          );
        return <Grid {...shared} app={app} sizing={tabs} lead={home() && <Recents app={app} />} />;
      }}
    </view>
  );
}
