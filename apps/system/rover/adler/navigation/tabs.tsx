import { preferences } from "./preferences.ts";
import {
  For,
  batch,
  createEffect,
  createMemo,
  createSignal,
  motion,
  onKey,
  requestClose,
  shortcutKey,
  untrack,
} from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { Icon, colors, dialogOpen, focusSearch, t, textFocused } from "@lantharos/kontur";
import { type Browser, type Place, type Spot, type View, label } from "../model.ts";

type Launch = [[Place, string[]][], "open" | "reveal" | "properties"];

interface Tab {
  reveal?: { uris: string[]; mode: Launch[1] };
  place: Place;
  spot: Spot;
  back: Spot[];
  next: Spot[];
  view: View;
  query: string;
}

export function tabs(app: Browser) {
  const restored = feed<{ tabs: Place[]; active: number }>("window.restored")();
  const [items, setItems] = createSignal<Tab[]>([]);
  const [current, setCurrent] = createSignal(restored?.tabs[restored.active] ? restored.active : 0);
  const layout = preferences(app);
  const launch = feed<Launch>("rover.launch");
  const activation = feed<Launch>("rover.activate");
  const closed: Tab[] = [];
  let pending: string | null = null;
  const fresh = (place: Place): Tab => ({
    place,
    spot: { uri: place.uri, scroll: 0, marked: [] },
    back: [],
    next: [],
    view: app.mode(),
    query: "",
  });
  const snapshot = (): Tab => ({
    place: app.current()!,
    spot: app.spot(),
    back: app.previous(),
    next: app.next(),
    view: app.mode(),
    query: app.query(),
  });
  const targets = ([places, mode]: Launch) =>
    places.map(([place, uris]): Tab => ({
      ...fresh(place),
      reveal: uris.length ? { uris, mode } : undefined,
    }));
  createEffect(() => {
    const place = app.current();
    if (!place || items().length) return;
    const first = launch();
    untrack(() => {
      if (first) {
        setCurrent(0);
        setItems(targets(first));
      } else {
        const tabs = restored?.tabs.length ? restored.tabs : [place];
        setItems(tabs.map(fresh));
      }
    });
  });
  const waiting: Launch[] = [];
  let handled: Launch | undefined;
  createEffect(() => {
    const request = activation();
    if (request && request !== handled) {
      waiting.push(request);
      handled = request;
    }
    if (!waiting.length || !items().length || dialogOpen()) return;
    untrack(() => {
      const list = saved();
      show([...list, ...waiting.splice(0).flatMap(targets)], list.length);
    });
  });
  createEffect(() => {
    const place = app.current();
    const tab = items()[current()];
    const loaded = app.loaded();
    if (!place || !tab || (pending && pending !== place.uri && pending !== app.folder()!.reveal)) return;
    untrack(() => {
      if (pending) {
        pending = null;
        app.search(tab.query);
      }
      if (!loaded || !tab.reveal || tab.place.uri !== place.uri) return;
      const { uris, mode } = tab.reveal;
      delete tab.reveal;
      const selected = new Set(uris);
      const entries = app.entries().filter((entry) => selected.has(entry.uri));
      if (entries.some((entry) => entry.hidden)) app.showHidden(true);
      app.choose(uris);
      if (mode === "properties") app.inspect(false, entries);
      if (mode === "open") {
        const archives = entries.filter((entry) => entry.archive && !entry.locked).map((entry) => entry.uri);
        if (archives.length) app.execute({ action: "extract", uris: archives });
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
    if (!pending && app.current()) list[current()] = snapshot();
    return list;
  }
  function show(list: Tab[], index: number) {
    const tab = list[index]!;
    pending = app.location() === tab.place.uri ? null : tab.place.uri;
    batch(() => {
      setItems(list);
      setCurrent(index);
      focusSearch(false);
      app.restore(tab.spot, tab.back, tab.next);
      app.show(tab.view);
      if (!pending) app.search(tab.query);
    });
  }
  function add(place = app.current()) {
    if (!place) return;
    const list = saved();
    show([...list, fresh(place)], list.length);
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
    if (dialogOpen() || textFocused() || !key.ctrl || !items().length || key.repeat) return;
    if (key.key === "1") layout.view("list");
    if (key.key === "2") layout.view("grid");
    if (key.key === "3") layout.view("columns");
    if (app.view() === "grid") layout.zoomKey(key.key);
    if (shortcutKey(key) === "t") {
      if (!key.shift) add();
      else if (closed.length) show([...saved(), closed.pop()!], items().length);
    }
    if (shortcutKey(key) === "w") close(current());
    if (key.key === "Tab" || key.key === "ISO_Left_Tab")
      activate((current() + (key.shift ? -1 : 1) + items().length) % items().length);
  });
  return { items, current, activate, close, add, ...layout };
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
        class="h-9 mx-5 p-[3px] rounded-full bg-raised shrink-0 gap-1 items-center mb-3"
        onLayout={(w) => setAvailable(Math.max(1, Math.floor((w - 40) / 136)))}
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
                class="h-[30px] min-w-0 w-0 grow gap-2 pl-3 pr-1.5 rounded-full items-center"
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
                      class="absolute inset-0 rounded-full bg-pressed"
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
                  class="grow min-w-0 text-body truncate"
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
        <view
          class="size-[30px] shrink-0 rounded-full items-center justify-center hover:bg-hover"
          accessibility={{ role: "button", label: t("rover-new-tab") }}
          onClick={() => tabs.add()}
        >
          <Icon name="plus" size={15} color={colors.muted} />
        </view>
      </view>
    );
}
