import { preferences } from "./preferences.ts";
import {
  For,
  batch,
  createEffect,
  createMemo,
  createSignal,
  feed,
  motion,
  onKey,
  post,
  requestClose,
  untrack,
} from "@lantharos/adler";
import { Icon, colors, dialogOpen, focusSearch, t, textFocused } from "@luft/porcelain";
import { type Browser, type Place, label } from "../model.ts";

interface Tab {
  place: Place;
  back: string[];
  next: string[];
  list: boolean;
  columns: boolean;
  query: string;
}

export function tabs(app: Browser) {
  const restored = feed<{ tabs: Place[]; active: number }>("window.restored")();
  const [items, setItems] = createSignal<Tab[]>([]);
  const [current, setCurrent] = createSignal(restored?.tabs[restored.active] ? restored.active : 0);
  const [columns, setColumns] = createSignal(false);
  const layout = preferences(app, (mode) =>
    batch(() => {
      setColumns(mode === "columns");
      app.showList(mode === "list");
    }),
  );
  const launch = feed<[[Place, string[]][], "open" | "reveal" | "properties"]>("rover.launch");
  const reveal = new Map<string, string[]>();
  let initialized = false;
  const closed: Tab[] = [];
  let pending: string | null = null;
  const snapshot = (place: Place): Tab => ({
    place,
    back: app.previous(),
    next: app.next(),
    list: app.list(),
    columns: columns(),
    query: app.query(),
  });
  createEffect(() => {
    const place = app.current();
    const request = launch();
    if (!place) return;
    untrack(() => {
      if (request && !initialized) {
        initialized = true;
        const [targets] = request;
        setItems(
          targets.map(([target, uris]) => {
            if (uris.length) reveal.set(target.uri, uris);
            return snapshot(target.uri === place.uri ? place : target);
          }),
        );
      }
      if (!items().length) {
        const tabs = restored?.tabs.length ? restored.tabs : [place];
        setItems(tabs.map((tab) => snapshot(tab)));
      }
      if (pending === place.uri) {
        pending = null;
        app.search(items()[current()]!.query);
      }
      const uris = reveal.get(place.uri);
      if (uris) {
        reveal.delete(place.uri);
        const targets = new Set(uris);
        const entries = app.folder()!.entries.filter((entry) => targets.has(entry.uri));
        if (entries.some((entry) => entry.hidden)) app.showHidden(true);
        app.choose(uris);
        if (request?.[1] === "properties") app.inspect(false, entries);
        if (request?.[1] === "open") {
          const archives = entries.filter((entry) => entry.archive && !entry.locked).map((entry) => entry.uri);
          if (archives.length) app.execute({ action: "extract", uris: archives });
        }
      }
    });
  });
  createEffect(() => {
    const list = items();
    const active = current();
    if (!app.location() || !list.length) return;
    const tabs: Place[] = [];
    let index = 0;
    list.forEach((tab, i) => {
      const { uri, name, icon } = i === active && !pending ? untrack(app.current)! : tab.place;
      if (/^[^:]+:\/\/[^/]*:[^/]*@|[?#]/.test(uri)) return;
      if (i === active) index = tabs.length;
      tabs.push({ uri, name, icon });
    });
    post("window.keep", { tabs, active: index });
  });
  function saved() {
    const list = items().slice();
    if (!pending && app.current()) list[current()] = snapshot(app.current()!);
    return list;
  }
  function show(list: Tab[], index: number) {
    const tab = list[index]!;
    pending = app.location() === tab.place.uri ? null : tab.place.uri;
    batch(() => {
      setItems(list);
      setCurrent(index);
      focusSearch(false);
      app.restore(tab.place.uri, tab.back, tab.next);
      app.showList(tab.list);
      setColumns(tab.columns);
      app.search(pending ? "" : tab.query);
      app.select(null);
    });
  }
  function add(place = app.current()) {
    if (!place) return;
    const list = saved();
    show([...list, { ...snapshot(place), back: [], next: [], query: "" }], list.length);
  }
  function close(index: number) {
    const list = saved();
    if (list.length === 1) return requestClose();
    closed.push(list.splice(index, 1)[0]!);
    if (closed.length > 20) closed.shift();
    if (index === current()) show(list, Math.min(index, list.length - 1));
    else
      batch(() => {
        setItems(list);
        if (index < current()) setCurrent((i) => i - 1);
      });
  }
  function activate(index: number) {
    if (index !== current()) show(saved(), index);
  }
  onKey((key) => {
    if (dialogOpen() || textFocused() || app.menu() || !key.ctrl || !items().length || key.repeat) return;
    if (key.key === "1") layout.view("list");
    if (key.key === "2") layout.view("grid");
    if (key.key === "3") layout.view("columns");
    if (!columns() && !app.list()) layout.zoomKey(key.key);
    if (key.key.toLowerCase() === "t") {
      if (!key.shift) add();
      else if (closed.length) show([...saved(), closed.pop()!], items().length);
    }
    if (key.key === "w") close(current());
    if (key.key === "Tab" || key.key === "ISO_Left_Tab")
      activate((current() + (key.shift ? -1 : 1) + items().length) % items().length);
  });
  return { items, current, activate, close, add, columns, ...layout };
}

export type Tabs = ReturnType<typeof tabs>;

export function TabStrip({ tabs, app }: { tabs: Tabs; app: Browser }) {
  const [available, setAvailable] = createSignal(5);
  const [start, scroll] = createSignal(0);
  const limit = () => Math.max(0, tabs.items().length - available());
  createEffect(() => {
    const index = tabs.current(),
      room = available(),
      last = limit();
    scroll((from) => Math.max(0, Math.min(last, Math.min(index, Math.max(from, index - room + 1)))));
  });
  const multiple = createMemo(() => tabs.items().length > 1);
  const visible = () =>
    tabs
      .items()
      .slice(start(), start() + available())
      .map((_, i) => i + start());
  return () =>
    multiple() && (
      <view
        class="h-[37px] mx-5 p-[3px] rounded-[12px] bg-recess shrink-0 gap-1 items-center mb-3"
        onLayout={(w) => setAvailable(Math.max(1, Math.floor((w - 6) / 136)))}
        onScroll={(dy) => scroll((i) => Math.max(0, Math.min(limit(), i + Math.sign(dy))))}
      >
        <For each={visible} by={(index) => index}>
          {(item) => {
            const index = item();
            const tab = () => tabs.items()[index]!;
            const selected = () => tabs.current() === index;
            const place = () => (selected() ? (app.current() ?? tab().place) : tab().place);
            const query = () => (selected() ? app.query() : tab().query).trim();
            const title = () => query() || label(place());
            return (
              <view
                class="h-[31px] min-w-0 w-0 grow gap-2 pl-2.5 pr-1.5 rounded-[9px] items-center"
                style={() => ({
                  pressed: { background: colors.selected },
                  hover: selected() ? undefined : { background: colors.hover },
                })}
                onFiles={app.dropTarget(
                  () => (selected() ? app.location() : tab().place.uri),
                  () => tabs.activate(index),
                  undefined,
                  450,
                )}
                onClick={() => tabs.activate(index)}
                onMiddleClick={() => tabs.close(index)}
                accessibility={() => ({ role: "button", label: title(), checked: selected() })}
              >
                {() =>
                  selected() && (
                    <view
                      class="absolute inset-0 rounded-[9px] bg-pressed"
                      style={{
                        layoutId: motion() === "full" ? "rover-tab" : undefined,
                        boxShadow: { y: 1, blur: 3, color: "#00000029" },
                      }}
                    />
                  )
                }
                {() => {
                  const target = place();
                  const icon = query()
                    ? "search"
                    : (app.places()?.find((p) => p.uri === target.uri)?.icon ?? target.icon);
                  return <Icon name={icon} size={15} color={selected() ? colors.text : colors.muted} />;
                }}
                <view
                  class="grow min-w-0 text-sm truncate"
                  style={() => ({ color: selected() ? colors.text : colors.muted, fontWeight: selected() ? 600 : 500 })}
                >
                  {title}
                </view>
                <view
                  class="size-5 rounded-full items-center justify-center hover:bg-selected"
                  accessibility={{ role: "button", label: t("rover-tabs-close") }}
                  onClick={() => tabs.close(index)}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </view>
              </view>
            );
          }}
        </For>
      </view>
    );
}
