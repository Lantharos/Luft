import { createEffect, createMemo, feed, post, untrack, type Accessor, type Child, type Key } from "@lantharos/adler";
import { colors, createSelection, Icon, List, t } from "@luft/kontur";
import { listing } from "../files.tsx";
import { Art } from "../listing/art.tsx";
import { EntryName } from "../listing/name.tsx";
import { label, type Browser, type Entry, type Place } from "../model.ts";
import type { Tabs } from "./tabs.tsx";

type App = Browser | Pick<Browser, "places">;

export function Column({ folder, count, children }: { folder: Accessor<Place>; count: () => number; children: Child }) {
  return (
    <view class="flex-col grow w-0 min-h-0">
      <view class="h-8 px-5 items-center gap-2 shrink-0">
        <view class="grow min-w-0 text-body font-semibold truncate">{() => label(folder())}</view>
        <view class="text-caption text-muted">{count}</view>
      </view>
      {children}
    </view>
  );
}

export const columnRow = (app: App) => (item: Accessor<Entry>) => () => {
  const entry = item();
  return (
    <view class="w-full items-center gap-2.5 px-2.5">
      <view class="size-[23px] shrink-0 items-center justify-center">
        <Art app={app} entry={entry} size={18} height={23} />
      </view>
      <EntryName app={app} entry={entry}>
        {() => <view class="text-body grow min-w-0 truncate-middle">{entry.name}</view>}
      </EntryName>
      {entry.directory && <Icon name="go-next" size={13} color={colors.muted} />}
    </view>
  );
};

/** The folder around this one, with this one marked in it. */
export function Siblings(props: {
  app: App;
  items: Accessor<Entry[]>;
  location: Accessor<string | undefined>;
  open: (entry: Entry) => void;
}) {
  const { app, items, location, open } = props;
  const selection = createSelection(items, ({ uri }) => uri, { multiple: false });
  createEffect(() => {
    const here = location();
    items();
    if (here) untrack(() => selection.select(here));
  });
  return (
    <List
      label={t("rover-pane-label")}
      items={items}
      selection={selection}
      rowHeight={36}
      margin={10}
      openOnClick
      onOpen={open}
    >
      {columnRow(app)}
    </List>
  );
}

export function Columns({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const ancestors = feed<{ uri: string; entries: Entry[] }>("rover.parent");
  const parent = createMemo(() => app.folder()?.path.at(-2));
  createEffect(() => {
    const place = parent();
    if (place) post("rover.parent", place.uri);
  });
  const siblings = createMemo(() =>
    ancestors()?.uri === parent()?.uri ? (ancestors()?.entries.filter((e) => app.hidden() || !e.hidden) ?? []) : [],
  );
  function onKey({ key, repeat, alt, ctrl, logo }: Key) {
    if (alt || ctrl || logo) return;
    const entry = app.selected();
    if (key === "space" && !repeat) app.inspect(true);
    else if (key === "Left" || key === "BackSpace") app.up();
    else if (key === "Right" && entry?.directory) app.activate(entry);
    else return;
    return true;
  }
  return (
    <view class="w-0 grow min-h-0 pt-2">
      {() =>
        parent() && (
          <>
            <Column folder={() => parent()!} count={() => siblings().length}>
              <Siblings app={app} items={siblings} location={app.location} open={app.activate} />
            </Column>
            <view class="w-px my-2 bg-line" />
          </>
        )
      }
      {() =>
        app.current() && (
          <Column folder={() => app.current()!} count={() => app.files().length}>
            <List
              {...listing(app, tabs)}
              rowHeight={36}
              margin={10}
              openOnClick={(entry) => entry.directory}
              onKey={onKey}
            >
              {columnRow(app)}
            </List>
          </Column>
        )
      }
    </view>
  );
}
