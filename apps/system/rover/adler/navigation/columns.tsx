import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  untrack,
  type Accessor,
  type Child,
  type Key,
} from "@lantharos/adler";
import { post } from "@lantharos/adler/shell";
import { colors, createScroller, createSelection, Icon, List, Loading, t } from "@lantharos/kontur";
import { listing } from "../files.tsx";
import type { Listings } from "../folder/listings.ts";
import { Art } from "../listing/art.tsx";
import { EntryName } from "../listing/name.tsx";
import { label, type Browser, type Entry, type Place } from "../model.ts";
import type { Tabs } from "./tabs.tsx";

type App = Pick<Browser, "places">;

/** How narrow a column gets before the ones furthest up scroll out of sight. */
const NARROWEST = 220;

function Column({ folder, count, children }: { folder: Accessor<Place>; count: () => number; children: Child }) {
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

interface StripProps {
  app: App;
  listings: Listings;
  /** The folders from the top down to the one that’s open. */
  path: Accessor<Place[]>;
  /** The selected folder, which shows what’s in it beside it. */
  ahead: Accessor<Place | undefined>;
  /** Leaves out what’s hidden, and puts the rest in order. */
  arrange: (entries: Entry[], folder: string) => Entry[];
  open: (folder: string) => void;
  reveal: (folder: string, uri: string) => void;
  count: Accessor<number>;
  /** The list of the folder that’s open. */
  children: Child;
}

/** Every folder on the way to this one, side by side. */
export function ColumnStrip(props: StripProps) {
  const { app, listings, path, ahead, arrange, open, reveal, count } = props;
  const places = createMemo(() => {
    const next = ahead();
    return next ? [...path(), next] : path();
  });
  const here = createMemo(() => path().at(-1)?.uri);
  createEffect(() => {
    const open = here();
    const beside = places()
      .map(({ uri }) => uri)
      .filter((uri) => uri !== open);
    post("folder.beside", beside);
  });
  onCleanup(() => post("folder.beside", []));

  const [content, measure] = createSignal(0);
  const scroller = createScroller(content);
  const [stepping, step] = createSignal(true);
  const fit = () => Math.max(1, Math.floor(scroller.visible() / NARROWEST));
  const width = () => Math.floor(scroller.visible() / fit());
  /** Always leaves room for what’s in a selected folder, so selecting one moves nothing. */
  createEffect(() => measure((path().length + 1) * width()));
  createEffect(() => {
    path();
    const end = scroller.end();
    untrack(() => {
      step(true);
      scroller.to(end);
    });
  });

  function Neighbours({ folder, next }: { folder: string; next: Accessor<string | undefined> }) {
    const known = createMemo(() => listings.of(folder));
    const items = createMemo(() => arrange(known()?.entries ?? [], folder));
    const selection = createSelection(items, ({ uri }) => uri, { multiple: false });
    createEffect(() => {
      const uri = next();
      items();
      untrack(() => selection.select(uri ?? null));
    });
    return (
      <Column folder={() => places().find(({ uri }) => uri === folder)!} count={() => items().length}>
        {() =>
          known() ? (
            <List
              label={t("rover-pane-label")}
              items={items}
              selection={selection}
              rowHeight={36}
              margin={10}
              openOnClick
              onOpen={(entry) => (entry.directory ? open(entry.uri) : reveal(folder, entry.uri))}
            >
              {columnRow(app)}
            </List>
          ) : (
            <Loading label={t("rover-pane-label")} />
          )
        }
      </Column>
    );
  }

  return (
    <view
      class="grow w-0 min-h-0 overflow-hidden"
      sideways
      smoothScroll
      onScroll={(_, sideways) => {
        step(false);
        scroller.by(sideways);
      }}
      onLayout={(width) => scroller.port.onLayout(width, width)}
    >
      <view
        class="shrink-0 min-h-0"
        style={() => ({ x: -scroller.offset(), settle: stepping() ? "smooth" : "follow" })}
      >
        <For each={places} by={({ uri }) => uri}>
          {(place) => {
            const { uri } = untrack(place);
            const next = () => places()[places().findIndex((other) => other.uri === uri) + 1]?.uri;
            return (
              <view class="shrink-0 min-h-0" style={() => ({ width: width() })}>
                {() =>
                  uri === here() ? (
                    <Column folder={() => path().at(-1)!} count={count}>
                      {props.children}
                    </Column>
                  ) : (
                    <Neighbours folder={uri} next={next} />
                  )
                }
                {() => next() && <view class="w-px my-2 bg-line" />}
              </view>
            );
          }}
        </For>
      </view>
    </view>
  );
}

export function Columns({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const ahead = createMemo(() => {
    const [entry, ...others] = app.selectedEntries();
    if (entry?.directory && !entry.locked && !others.length) return entry;
  });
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
      <ColumnStrip
        app={app}
        listings={app.listings}
        path={() => app.folder()?.path ?? []}
        ahead={ahead}
        arrange={app.arrange}
        open={app.visit}
        reveal={app.revealIn}
        count={() => app.files().length}
      >
        {() =>
          app.loaded() ? (
            <List {...listing(app, tabs)} rowHeight={36} margin={10} onKey={onKey}>
              {columnRow(app)}
            </List>
          ) : (
            <Loading label={t("rover-pane-label")} />
          )
        }
      </ColumnStrip>
    </view>
  );
}
