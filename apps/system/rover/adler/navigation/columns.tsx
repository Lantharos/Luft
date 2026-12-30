import { typeSelect } from "./type-select.ts";
import { createEffect, createMemo, createSignal, feed, onKey, post, type Accessor, For } from "@lantharos/adler";
import { colors, dialogOpen, Icon, t, textFocused } from "@luft/kontur";
import { label, type Browser, type Entry, type Place } from "../model.ts";
import { FolderFailure } from "../listing/empty.tsx";
import { EntryName } from "../listing/name.tsx";
import { Art } from "../listing/art.tsx";
import { ContextMenu } from "../actions.tsx";
import type { Tabs } from "./tabs.tsx";

const height = 35;

function Column({
  app,
  tabs,
  folder,
  files,
  parent,
}: {
  app: Browser;
  tabs: Tabs;
  folder: Place;
  files: Accessor<Entry[]>;
  parent?: boolean;
}) {
  const [room, setRoom] = createSignal(0);
  const [offset, scroll] = createSignal(0);
  const focus = createMemo(() => (parent ? files().findIndex((f) => f.uri === app.location()) : app.selectedIndex()));
  const limit = createMemo(() => Math.max(0, files().length * height - room()));
  const y = createMemo(() => Math.min(limit(), offset()));
  const first = createMemo(() => Math.floor(y() / height));
  const last = createMemo(() => Math.ceil((y() + room()) / height));
  createEffect(() => {
    const top = focus() * height,
      visible = room();
    if (top >= 0 && visible) scroll((pos) => Math.max(0, Math.min(top, Math.max(pos, top + height - visible))));
  });
  const activate = (entry: Entry) => {
    if (entry.directory) app.activate(entry);
    else if (parent) app.activate(entry);
    else app.click(entry);
  };
  return (
    <view class="flex-col grow w-0 min-h-0 px-2">
      <view class="h-8 px-2 items-center gap-2">
        <view class="grow min-w-0 text-body font-semibold truncate">{label(folder)}</view>
        <view class="text-caption text-muted">{() => files().length}</view>
      </view>
      <view class="h-px mx-2 mb-1.5 bg-line shrink-0" />
      <view
        class="grow min-h-0 overflow-hidden flex-col"
        onLayout={(_, h) => setRoom(h)}
        onFiles={app.dropTarget(folder.uri)}
        smoothScroll
        onScroll={(dy) => scroll(Math.max(0, Math.min(limit(), y() + dy)))}
      >
        {() =>
          !files().length &&
          (!parent && app.folder()?.error ? (
            <FolderFailure app={app} />
          ) : (
            <view class="text-body text-muted p-3">{t("rover-empty-folder-title")}</view>
          ))
        }
        <For
          each={() =>
            files()
              .slice(first(), last())
              .map((entry, i) => ({ entry, index: i + first() }))
          }
          by={(row) => row.entry}
        >
          {(row) => {
            const entry = row().entry;
            let point: [number, number] = [0, 0];
            return (
              <view
                class="absolute w-full items-center gap-2 px-2 rounded-small"
                style={() => ({
                  height,
                  settle: "follow",
                  y: row().index * height - y(),
                  background: (parent ? app.location() === entry.uri : app.contains(entry))
                    ? colors.selected
                    : undefined,
                  hover: { background: colors.hover },
                })}
                onClick={() => activate(entry)}
                onMiddleClick={() => entry.directory && !entry.locked && tabs.add(entry)}
                givesFiles={() => ({ uris: parent ? [entry.uri] : app.dragging(entry) })}
                onFiles={
                  entry.directory && !entry.locked ? app.dropTarget(entry.uri, () => app.visit(entry.uri)) : undefined
                }
                onMenu={
                  parent
                    ? undefined
                    : (x, y) => {
                        point = [x, y];
                        if (!app.contains(entry)) app.select(entry.uri);
                        app.setMenu(entry.uri);
                      }
                }
                accessibility={{ role: "listitem", label: entry.name }}
              >
                <view class="size-[23px] shrink-0 items-center justify-center">
                  <Art app={app} entry={entry} size={18} height={23} />
                </view>
                <EntryName app={app} entry={entry}>
                  {() => <view class="text-body grow min-w-0 truncate-middle">{entry.name}</view>}
                </EntryName>
                {entry.directory && <Icon name="go-next" size={13} color={colors.muted} />}
                {!parent && <ContextMenu tabs={tabs} app={app} id={entry.uri} point={() => point} />}
              </view>
            );
          }}
        </For>
      </view>
    </view>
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
  const findName = typeSelect(app.files, app.selectedIndex, (index) => app.select(app.files()[index]!.uri));
  onKey((key) => {
    if (textFocused() || dialogOpen() || app.menu() || app.dialog() || key.ctrl || key.alt || key.logo || findName(key))
      return;
    if (key.key === "space" && !key.repeat) return app.inspect(true);
    const selected = app.selected();
    if (key.key === "Left" || key.key === "BackSpace") app.up();
    if (key.key === "Return" && selected) app.activate(selected);
    if (key.key === "Right" && selected?.directory) app.activate(selected);
    if (key.key === "Up" || key.key === "Down") {
      const index = Math.max(0, Math.min(app.files().length - 1, app.selectedIndex() + (key.key === "Up" ? -1 : 1)));
      const entry = app.files()[index];
      if (entry) (key.shift ? app.extend : app.select)(entry.uri);
    }
  });
  return (
    <view class="w-0 grow min-h-0 px-2">
      {() =>
        parent() && (
          <>
            <Column parent tabs={tabs} app={app} folder={parent()!} files={siblings} />
            <view class="w-px bg-line" />
          </>
        )
      }
      {() => app.current() && <Column app={app} tabs={tabs} folder={app.current()!} files={app.files} />}
    </view>
  );
}
