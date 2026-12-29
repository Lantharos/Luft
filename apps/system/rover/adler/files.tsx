import { typeSelect } from "./navigation/type-select.ts";
import { EmptyState, FolderFailure } from "./listing/empty.tsx";
import { gutter, marquee } from "./listing/marquee";
import { grid } from "./listing/groups";
import { fields, Head, Cells } from "./listing/fields";
import { For, batch, createEffect, createMemo, createSignal, onKey, tone, type Style } from "@lantharos/adler";
import { colors, textFocused, dialogOpen, t } from "@luft/porcelain";
import { ContextMenu } from "./actions.tsx";
import type { Tabs } from "./navigation/tabs.tsx";
import { Art } from "./art.tsx";
import { CloudMark } from "./connections/index.tsx";
import { type Browser, type Entry } from "./model.ts";

function Row({ entry, app, layout }: { entry: Entry; app: Browser; layout: ReturnType<typeof fields> }) {
  return (
    <view class="w-full px-2.5 items-center gap-2.5">
      <view class="size-[26px] shrink-0 items-center justify-center">
        <Art entry={entry} app={app} size={21} height={26} />
      </view>
      <view class="text-sm text-text truncate grow min-w-0">{entry.name}</view>
      <CloudMark entry={entry} />
      <Cells entry={entry} fields={layout} />
    </view>
  );
}

function Tile({ entry, app, size }: { entry: Entry; app: Browser; size: number }) {
  const dot = entry.directory ? -1 : entry.name.lastIndexOf(".");
  const stem = dot > 0 ? entry.name.slice(0, dot) : entry.name;
  return (
    <view class="flex-col w-full px-1.5 gap-1.5">
      <view class="items-center justify-center" style={{ height: size + 6 }}>
        <Art entry={entry} app={app} size={size * 0.9} height={size + 6} />
      </view>
      <view class="items-center justify-center gap-1.5">
        <view class="items-center min-w-0 text-sm text-text">
          <view class="min-w-0 truncate">{stem}</view>
          {dot > 0 && (
            <view class="shrink-0 truncate" style={{ maxWidth: "45%" }}>
              {entry.name.slice(dot)}
            </view>
          )}
        </view>
        <CloudMark entry={entry} />
      </view>
    </view>
  );
}

function Empty({ app }: { app: Browser }) {
  if (app.folder()?.error) return <FolderFailure app={app} />;
  if (app.query())
    return (
      <EmptyState
        icon="search"
        title={t("rover-empty-no-matches-title")}
        action={t("rover-empty-clear-search")}
        run={() => app.search("")}
      />
    );
  if (app.inTrash()) return <EmptyState icon="user-trash" title={t("rover-trash-empty")} />;
  if (app.location() === "recent:///")
    return <EmptyState icon="document-open-recent" title={t("rover-empty-recent-title")} />;
  const title = t("rover-empty-folder-title");
  if (app.virtual()) return <EmptyState icon="folder-open" title={title} />;
  return (
    <EmptyState icon="folder-open" title={title} action={t("rover-new-folder")} run={() => app.create("folder")} />
  );
}

export function Files({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const [over, highlight] = createSignal<string | null>(null);
  const [width, setWidth] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [scroll, setScroll] = createSignal(0);
  const columns = createMemo(() => (app.list() ? 1 : Math.max(1, Math.round(width() / (tabs.grid() + 72)))));
  const rowHeight = () => (app.list() ? 40 : tabs.grid() + 64);
  const showHead = createMemo(() => app.list() && app.files().length > 0);
  const layout = fields(tabs, width);
  const groups = grid(app, columns, rowHeight);
  const limit = createMemo(() => Math.max(0, groups.height() - height()));
  const offset = createMemo(() => Math.min(limit(), scroll()));
  const visible = () => groups.visible(offset(), height());
  const area = marquee(app, groups, width, offset);

  createEffect(() => {
    app.location();
    app.query();
    app.hidden();
    app.descending();
    app.sort();
    app.groupBy();
    app.list();
    setScroll(0);
  });

  function moveTo(index: number, extend: boolean) {
    if (!app.files().length) return;
    const at = Math.max(0, Math.min(index, app.files().length - 1));
    const top = groups.position(at).top;
    const bottom = top + rowHeight();
    if (top < offset()) setScroll(top);
    else if (bottom > offset() + height()) setScroll(bottom - height());
    (extend ? app.extend : app.select)(app.files()[at]!.uri);
  }

  const findName = typeSelect(app.files, app.selectedIndex, (index) => moveTo(index, false));
  let background: [number, number] = [0, 0];
  onKey((key) => {
    if (textFocused() || dialogOpen() || app.dialog() || app.menu()) return;
    const move = (index: number) => moveTo(index, key.shift);
    const entry = app.selected();
    if (key.alt || key.ctrl || key.logo || findName(key)) return;
    if (key.key === "space" && !key.repeat) return app.inspect(true);
    if (key.key === "Menu" || (key.shift && key.key === "F10")) {
      background = [10, 10];
      app.setMenu("pane");
      return;
    }
    const at = app.selectedIndex();
    const page = Math.max(1, Math.floor(height() / rowHeight()));
    switch (key.key) {
      case "Escape":
        area.finish();
        return app.select(null);
      case "BackSpace":
        return app.up();
      case "Left":
        return app.list() ? app.up() : move(at - 1);
      case "Right":
        return app.list() ? entry?.directory && app.activate(entry) : move(at + 1);
      case "Up":
        return move(at - columns());
      case "Down":
        return move(at < 0 ? 0 : at + columns());
      case "Home":
        return move(0);
      case "End":
        return move(app.files().length - 1);
      case "Prior":
        return move(at - page * columns());
      case "Next":
        return move(at + page * columns());
      case "Return":
      case "KP_Enter":
        if (entry && !key.repeat) app.activate(entry);
    }
  });

  function style(index: number, entry: Entry): Style {
    const size = width() / columns();
    const point = groups.position(index);
    const top = point.top - offset();
    const left = point.column * size;
    const selection = tone(colors.accent) + "33";
    const selected = app.contains(entry) || over() === entry.uri;

    return {
      width: size - (app.list() ? 0 : 6),
      height: rowHeight() - (app.list() ? 0 : 6),
      inset: [top, null, null, gutter + left + (app.list() ? 0 : 3)],
      radius: app.list() ? 9 : 13,
      opacity: app.cutItems().has(entry.uri) ? 0.55 : 1,
      background: selected ? selection : undefined,
      pressed: { background: colors.selected },
      hover: { background: selected ? selection : colors.hover },
    };
  }

  return (
    <view class="flex-col grow min-w-0 w-0 pt-2">
      {() => showHead() && <Head app={app} fields={layout} />}
      <view
        class="relative grow min-h-0 overflow-hidden"
        accessibility={{ role: "list", label: t("rover-pane-label") }}
        onLayout={(w, h) =>
          batch(() => {
            setWidth(Math.max(0, w - 2 * gutter));
            setHeight(h);
          })
        }
        onDrag={area.drag}
        onClick={area.clear}
        onMenu={(x, y) => {
          if (!app.busy()) {
            background = [x, y];
            app.select(null);
            app.setMenu("pane");
          }
        }}
        onFiles={app.dropTarget()}
        onScroll={(delta) =>
          batch(() => {
            setScroll(Math.max(0, Math.min(limit(), offset() + delta)));
            area.update();
          })
        }
        style={() => ({ scrollFade: [Math.min(16, offset()), Math.min(16, limit() - offset())] })}
      >
        {() => app.folder() && !app.files().length && <Empty app={app} />}
        <ContextMenu tabs={tabs} app={app} id="pane" point={() => background} />
        <For each={() => groups.labels(offset(), height())} by={(g) => g.key}>
          {(group) => (
            <view
              class="absolute w-full h-9 items-center px-7 gap-2 text-sm"
              style={() => ({ y: group().top - offset() })}
            >
              <view class="font-semibold">{() => group().label}</view>
              <view class="text-muted">{() => group().count}</view>
            </view>
          )}
        </For>
        <For each={visible} by={(item) => item.entry}>
          {(item) => {
            const entry = item().entry;
            let point: [number, number] = [0, 0];
            return (
              <view
                class="absolute items-center justify-center overflow-hidden"
                style={() => style(item().index, entry)}
                onClick={() => app.click(entry)}
                onMiddleClick={entry.directory && !entry.locked ? () => tabs.add(entry) : undefined}
                onMenu={(x, y) => {
                  if (!app.busy()) {
                    point = [x, y];
                    if (!app.contains(entry)) app.select(entry.uri);
                    app.setMenu(entry.uri);
                  }
                }}
                onFiles={
                  entry.directory && !entry.locked
                    ? app.dropTarget(
                        entry.uri,
                        () => app.visit(entry.uri),
                        (value) => highlight(value ? entry.uri : null),
                      )
                    : undefined
                }
                givesFiles={() => ({ uris: app.dragging(entry) })}
                accessibility={{ role: "listitem", label: entry.name }}
              >
                <ContextMenu tabs={tabs} app={app} id={entry.uri} point={() => point} />
                {() =>
                  app.list() ? (
                    <Row app={app} entry={entry} layout={layout} />
                  ) : (
                    <Tile app={app} entry={entry} size={tabs.grid()} />
                  )
                }
              </view>
            );
          }}
        </For>
        {area.overlay}
      </view>
    </view>
  );
}
