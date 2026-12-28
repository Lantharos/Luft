import { For, batch, createEffect, createMemo, createSignal, onKey, tw, type Style } from "@lantharos/adler";
import { Icon, colors, textFocused, dialogOpen, t } from "@luft/porcelain";
import { ContextMenu } from "./actions.tsx";
import type { Tabs } from "./navigation/tabs.tsx";
import { Art } from "./art.tsx";
import { kind, type Browser, type Entry } from "./model.ts";

const selection = tw("bg-accent/20").background;

function Head({ app }: { app: Browser }) {
  function header(field: ReturnType<Browser["sort"]>) {
    const name = t("rover-sort-" + field);
    return (
      <view
        class="items-center gap-1.5 h-8 min-w-0"
        style={{
          width: field === "name" ? 0 : field === "kind" ? 136 : field === "size" ? 82 : 108,
          grow: field === "name" ? 1 : 0,
          justify: field === "size" ? "end" : "start",
        }}
        accessibility={{ role: "button", label: name }}
        onClick={() =>
          batch(() => {
            app.reverse(app.sort() === field ? !app.descending() : field === "modified" || field === "size");
            app.sortBy(field);
          })
        }
      >
        <view class="text-[13px] text-muted truncate">{name}</view>
        {() => app.sort() === field && <Icon name={app.descending() ? "go-down" : "go-up"} color={colors.muted} size={13} />}
      </view>
    );
  }
  return (
    <view class="items-center h-8 px-2.5 mx-[18px] gap-2.5 shrink-0">
      {header("name")}
      {header("kind")}
      {() => !app.details() && header("modified")}
      {header("size")}
    </view>
  );
}

function Row({ entry, app }: { entry: Entry; app: Browser }) {
  return (
    <view class="w-full px-2.5 items-center gap-2.5">
      <view class="size-[26px] shrink-0 items-center justify-center">
        <Art entry={entry} app={app} size={21} height={26} />
      </view>
      <view class="text-sm text-text truncate grow min-w-0">{entry.name}</view>
      <view class="w-[136px] text-[13px] text-muted truncate">{kind(entry)}</view>
      {() => !app.details() && <view class="w-[108px] text-[13px] text-muted truncate">{entry.modified}</view>}
      <view class="w-[82px] text-[13px] text-muted truncate text-right">{entry.size}</view>
    </view>
  );
}

function Tile({ entry, app, size }: { entry: Entry; app: Browser; size: number }) {
  return (
    <view class="flex-col w-full px-2.5 gap-2.5">
      <view class="items-center justify-center" style={{ height: size + 19 }}>
        <Art entry={entry} app={app} size={size * 0.66} height={size + 19} />
      </view>
      <view class="text-sm text-text text-center truncate">{entry.name}</view>
    </view>
  );
}

function Empty({ app }: { app: Browser }) {
  const error = app.folder()?.error;
  const label = error
    ? "rover-empty-failed-title"
    : app.query()
      ? "rover-empty-no-matches-title"
      : app.inTrash()
        ? "rover-trash-empty"
        : app.location() === "recent:///"
          ? "rover-empty-recent-title"
          : "rover-empty-folder-title";
  return (
    <view class="absolute inset-0 flex-col items-center justify-center gap-4 px-6">
      <Icon name="folder-open" color={colors.muted} size={50} />
      <view class="text-base text-muted text-center">{t(label)}</view>
      {error && <view class="text-sm text-muted text-center truncate">{error}</view>}
    </view>
  );
}

export function Files({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const [over, highlight] = createSignal<string | null>(null);
  const [width, setWidth] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [scroll, setScroll] = createSignal(0);
  const columns = createMemo(() => (app.list() ? 1 : Math.max(1, Math.round(width() / (tabs.grid() + 94)))));
  const rowHeight = () => (app.list() ? 40 : tabs.grid() + 78);
  const limit = createMemo(() => Math.max(0, Math.ceil(app.files().length / columns()) * rowHeight() - height()));
  const offset = createMemo(() => Math.min(limit(), scroll()));
  const first = createMemo(() => Math.floor(offset() / rowHeight()) * columns());
  const last = createMemo(() => Math.ceil((offset() + height()) / rowHeight()) * columns());
  const visible = () =>
    app
      .files()
      .slice(first(), last())
      .map((entry, i) => ({ entry, index: i + first() }));

  createEffect(() => {
    app.location();
    app.query();
    app.hidden();
    app.descending();
    app.sort();
    app.list();
    setScroll(0);
  });

  function moveTo(index: number, extend: boolean) {
    if (!app.files().length) return;
    const at = Math.max(0, Math.min(index, app.files().length - 1));
    const top = Math.floor(at / columns()) * rowHeight();
    const bottom = top + rowHeight();
    if (top < offset()) setScroll(top);
    else if (bottom > offset() + height()) setScroll(bottom - height());
    (extend ? app.extend : app.select)(app.files()[at]!.uri);
  }

  let background: [number, number] = [0, 0];
  onKey((key) => {
    if (textFocused() || dialogOpen() || app.dialog() || app.menu() || app.busy()) return;
    const move = (index: number) => moveTo(index, key.shift);
    const entry = app.selected();
    if (key.alt || key.ctrl || key.logo) return;
    if (key.key === "Menu" || (key.shift && key.key === "F10")) {
      background = [10, 10];
      app.setMenu("pane");
      return;
    }
    const at = app.selectedIndex();
    const page = Math.max(1, Math.floor(height() / rowHeight()));
    switch (key.key) {
      case "Escape":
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
      case "Page_Up":
        return move(at - page * columns());
      case "Page_Down":
        return move(at + page * columns());
      case "Return":
      case "KP_Enter":
        if (entry && !key.repeat) app.activate(entry);
    }
  });

  function style(index: number, entry: Entry): Style {
    const size = width() / columns();
    const top = Math.floor(index / columns()) * rowHeight() - offset();
    const left = (index % columns()) * size;
    const selected = app.contains(entry) || over() === entry.uri;

    return {
      width: size - (app.list() ? 0 : 6),
      height: rowHeight() - (app.list() ? 0 : 10),
      inset: [top, null, null, left + (app.list() ? 0 : 3)],
      radius: app.list() ? 9 : 13,
      opacity: app.cutItems().has(entry.uri) ? 0.55 : 1,
      background: selected ? selection : undefined,
      hover: { background: selected ? selection : colors.hover },
    };
  }

  return (
    <view class="flex-col grow min-w-0 w-0 pt-2">
      {() => app.list() && <Head app={app} />}
      <view
        class="relative grow min-h-0 overflow-hidden mx-[18px]"
        accessibility={{ role: "list", label: t("rover-pane-label") }}
        onLayout={(w, h) =>
          batch(() => {
            setWidth(w);
            setHeight(h);
          })
        }
        onClick={() => app.select(null)}
        onMenu={(x, y) => {
          if (!app.busy()) {
            background = [x, y];
            app.select(null);
            app.setMenu("pane");
          }
        }}
        onFiles={{ drop: (uris) => app.drop(uris) }}
        onScroll={(delta) => setScroll(Math.max(0, Math.min(limit(), offset() + delta * 3)))}
        style={() => ({ scrollFade: [Math.min(16, offset()), Math.min(16, limit() - offset())] })}
      >
        {() => app.folder() && !app.files().length && <Empty app={app} />}
        <ContextMenu tabs={tabs} app={app} id="pane" point={() => background} />
        <For each={visible} by={(item) => item.entry}>
          {(item) => {
            const entry = item().entry;
            let point: [number, number] = [0, 0];
            return (
              <view
                class="absolute items-center justify-center overflow-hidden"
                style={() => style(item().index, entry)}
                onClick={() => app.click(entry)}
                onMiddleClick={entry.directory ? () => tabs.add(entry) : undefined}
                onMenu={(x, y) => {
                  if (!app.busy()) {
                    point = [x, y];
                    if (!app.contains(entry)) app.select(entry.uri);
                    app.setMenu(entry.uri);
                  }
                }}
                onFiles={
                  entry.directory
                    ? { hover: (value) => highlight(value ? entry.uri : null), drop: (uris) => app.drop(uris, entry.uri) }
                    : undefined
                }
                givesFiles={() => ({ uris: app.dragging(entry) })}
                accessibility={{ role: "listitem", label: entry.name }}
              >
                <ContextMenu tabs={tabs} app={app} id={entry.uri} point={() => point} />
                {() => (app.list() ? <Row app={app} entry={entry} /> : <Tile app={app} entry={entry} size={tabs.grid()} />)}
              </view>
            );
          }}
        </For>
      </view>
    </view>
  );
}
