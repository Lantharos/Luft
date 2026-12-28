import { For, batch, createEffect, createMemo, createSignal, onKey, post, tw, type Style } from "@lantharos/adler";
import { Icon, colors, searchFocused, t } from "@luft/porcelain";
import { Art } from "./art.tsx";
import { kind, type Browser, type Entry } from "./model.ts";

const selection = tw("bg-accent/20").background;

function Head({ app }: { app: Browser }) {
  return (
    <view class="items-center h-8 px-2.5 mx-[18px] gap-2.5 shrink-0">
      <view
        class="items-center grow min-w-0 gap-1.5"
        accessibility={{ role: "button", label: t("rover-sort-name") }}
        onClick={() => app.reverse(!app.descending())}
      >
        <view class="text-[13px] text-muted">{t("rover-sort-name")}</view>
        {() => <Icon name={app.descending() ? "go-down" : "go-up"} color={colors.muted} size={13} />}
      </view>
      <view class="text-[13px] text-muted w-[136px] truncate">{t("rover-sort-kind")}</view>
      <view class="text-[13px] text-muted w-[82px] text-right truncate">{t("rover-sort-size")}</view>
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
      <view class="w-[82px] text-[13px] text-muted truncate text-right">{entry.size}</view>
    </view>
  );
}

function Tile({ entry, app }: { entry: Entry; app: Browser }) {
  return (
    <view class="flex-col w-full px-2.5 gap-2.5">
      <view class="items-center justify-center h-[107px]">
        <Art entry={entry} app={app} size={58} height={107} />
      </view>
      <view class="text-sm text-text text-center truncate">{entry.name}</view>
    </view>
  );
}

function Empty({ app }: { app: Browser }) {
  const error = app.folder()?.error;
  const label = error ? "rover-empty-failed-title" : app.query() ? "rover-empty-no-matches-title" : "rover-empty-folder-title";
  return (
    <view class="absolute inset-0 flex-col items-center justify-center gap-4 px-6">
      <Icon name="folder-open" color={colors.muted} size={50} />
      <view class="text-base text-muted text-center">{t(label)}</view>
      {error && <view class="text-sm text-muted text-center truncate">{error}</view>}
    </view>
  );
}

export function Files({ app }: { app: Browser }) {
  const [width, setWidth] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [scroll, setScroll] = createSignal(0);
  const columns = createMemo(() => (app.list() ? 1 : Math.max(1, Math.round(width() / 182))));
  const rowHeight = () => (app.list() ? 40 : 166);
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
    setScroll(0);
  });

  function move(index: number) {
    if (!app.files().length) return;
    const at = Math.max(0, Math.min(index, app.files().length - 1));
    const top = Math.floor(at / columns()) * rowHeight();
    const bottom = top + rowHeight();
    if (top < offset()) setScroll(top);
    else if (bottom > offset() + height()) setScroll(bottom - height());
    app.select(app.files()[at]!.uri);
  }

  onKey((key) => {
    const entry = app.selected();
    if (key.alt) {
      if (key.key === "Left") app.back();
      if (key.key === "Right") app.forward();
      if (key.key === "Up") app.up();
      if (key.key === "Down" && entry?.directory) app.activate(entry);
      if (key.key === "p") app.showDetails(!app.details());
      return;
    }
    if (key.ctrl || key.logo) {
      if (key.key === "1" || key.key === "2") app.showList(key.key === "1");
      if (key.key === "h") app.showHidden(!app.hidden());
      return;
    }
    if (key.key === "F5") post("refresh", null);
    if (searchFocused()) return;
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
    const selected = app.selected() === entry;
    return {
      width: size - (app.list() ? 0 : 6),
      height: rowHeight() - (app.list() ? 0 : 10),
      inset: [top, null, null, left + (app.list() ? 0 : 3)],
      radius: app.list() ? 9 : 13,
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
        onScroll={(delta) => setScroll(Math.max(0, Math.min(limit(), offset() + delta * 3)))}
        style={() => ({ scrollFade: [Math.min(16, offset()), Math.min(16, limit() - offset())] })}
      >
        {() => app.folder() && !app.files().length && <Empty app={app} />}
        <For each={visible} by={(item) => item.entry}>
          {(item) => {
            const entry = item().entry;
            return (
              <view
                class="absolute items-center justify-center overflow-hidden"
                style={() => style(item().index, entry)}
                onClick={() => app.click(entry)}
                givesFiles={() => ({ uris: [entry.uri] })}
                accessibility={{ role: "listitem", label: entry.name }}
              >
                {() => (app.list() ? <Row app={app} entry={entry} /> : <Tile app={app} entry={entry} />)}
              </view>
            );
          }}
        </For>
      </view>
    </view>
  );
}
