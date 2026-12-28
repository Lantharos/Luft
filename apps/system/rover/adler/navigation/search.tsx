import {
  after,
  createEffect,
  createMemo,
  createSignal,
  feed,
  For,
  onCleanup,
  onKey,
  open,
  post,
  type Accessor,
} from "@lantharos/adler";
import { colors, Icon, IconButton, Spinner, Switch, dialogOpen, focusSearch, t } from "@luft/porcelain";
import { label, type Browser } from "../model.ts";

interface Hit {
  name: string;
  uri: string;
  directory: boolean;
  path: string;
  parent: string;
  thumbnail: string | null;
  snippet: string | null;
}
interface Results {
  id: number;
  items: Hit[];
  done: boolean;
  truncated: boolean;
}

let serial = 0;
export function searchShortcut() {
  onKey((key) => {
    if (!dialogOpen() && key.ctrl && key.shift && key.key.toLowerCase() === "f") focusSearch(true);
  });
}

const kinds = ["any", "folder", "document", "image", "video", "audio", "archive", "code"];
const periods = ["any", "day", "week", "month", "year"];
const days = [0, 1, 7, 30, 365];
const sizes = ["any", "small", "medium", "large"];
const bounds = [{}, { maxSize: 999999 }, { minSize: 1000000, maxSize: 100000000 }, { minSize: 100000001 }];

function Filter(props: { name: string; options: string[]; value: Accessor<number>; set: (n: number) => void }) {
  const text = () => t("rover-search-" + props.name + "-" + props.options[props.value()]);
  const cycle = (step: number) => props.set((props.value() + step + props.options.length) % props.options.length);
  return (
    <view class="items-center w-0 grow rounded-[10px] bg-raised h-8 px-1">
      <IconButton keepFocus icon="go-previous" label={t("rover-toolbar-back")} onClick={() => cycle(-1)} />
      <view
        class="grow min-w-0 truncate text-[13px] text-center"
        onClick={() => cycle(1)}
        accessibility={() => ({ role: "button", label: t("rover-search-" + props.name) + " " + text() })}
      >
        {text}
      </view>
      <IconButton keepFocus icon="go-next" label={t("rover-toolbar-forward")} onClick={() => cycle(1)} />
    </view>
  );
}

export function SearchResults({ app }: { app: Browser }) {
  const text = app.query;
  const [selected, select] = createSignal(-1);
  const [kind, setKind] = createSignal(0);
  const [period, setPeriod] = createSignal(0);
  const [size, setSize] = createSignal(0);
  const [contents, setContents] = createSignal(false);
  const [found, setHits] = createSignal<Hit[]>([]);
  const [busy, setBusy] = createSignal(false);
  const [truncated, setTruncated] = createSignal(false);
  const [offset, scroll] = createSignal(0);
  const [height, measure] = createSignal(0);
  const result = feed<Results>("rover.results");
  const immediate = createMemo(() =>
    app
      .files()
      .filter((e) => !e.locked)
      .slice(0, 2000)
      .map((e) => ({
        name: e.name,
        uri: e.uri,
        thumbnail: e.thumbnail,
        directory: e.directory,
        parent: app.location()!,
        path: "",
        snippet: null,
      })),
  );
  const hits = createMemo(() => {
    if (!text().trim() || kind() || period() || size()) return found();
    const direct = immediate();
    const existing = new Set(direct.map((e) => e.uri));
    return [...direct, ...found().filter((hit) => !existing.has(hit.uri))].slice(0, 2000);
  });
  const row = 52;
  const first = createMemo(() => Math.floor(offset() / row));
  const last = createMemo(() => Math.ceil((offset() + height()) / row));
  const ready = () => !!(text().trim() || kind() || period() || size());
  let id = 0;
  createEffect(() => {
    const query = {
      root: app.folder()?.address,
      text: text().trim(),
      showHidden: app.hidden(),
      contents: contents(),
      kinds: kind() ? [kinds[kind()]] : [],
      modifiedAfter: period() ? Math.floor(Date.now() / 1000) - days[period()]! * 86400 : null,
      ...bounds[size()],
    };
    id = ++serial;
    setHits([]);
    scroll(0);
    select(-1);
    setBusy(ready());
    setTruncated(false);
    if (!ready()) return;
    onCleanup(after(175, () => post("rover.search", [id, query])));
    onCleanup(() => post("rover.search", null));
  });
  createEffect(() => {
    const batch = result();
    if (batch?.id !== id) return;
    setHits((list) => list.concat(batch.items));
    setBusy(!batch.done);
    setTruncated(batch.truncated);
  });
  function visit(hit: Hit, parent = false) {
    if (parent) return app.revealIn(hit.parent, hit.uri);
    app.search("");
    focusSearch(false);
    if (hit.directory) app.visit(hit.uri);
    else open(hit.uri);
  }
  onKey((key) => {
    if (dialogOpen() || key.ctrl || key.alt || key.logo) return;
    if (key.key === "Escape") {
      app.search("");
      focusSearch(false);
      return;
    }
    if (key.key === "Return" && !key.repeat) {
      const hit = hits()[Math.max(selected(), 0)];
      if (hit) visit(hit);
      return;
    }
    if (key.key !== "Up" && key.key !== "Down") return;
    const next = Math.min(hits().length - 1, Math.max(0, selected() + (key.key === "Down" ? 1 : -1)));
    if (next < 0) return;
    select(next);
    scroll((y) => Math.min(next * row, Math.max(y, (next + 1) * row - height())));
  });
  return (
    <view class="flex-col grow min-h-0 min-w-0 gap-3 px-6 pb-3">
      <view class="gap-2 shrink-0">
        <Filter name="kind" options={kinds} value={kind} set={setKind} />
        <Filter name="modified" options={periods} value={period} set={setPeriod} />
        <Filter name="size" options={sizes} value={size} set={setSize} />
      </view>
      <view class="items-center gap-3 shrink-0">
        <view class="grow min-w-0 truncate text-sm text-muted">
          {() =>
            !ready() ? (
              t("rover-search-start")
            ) : busy() ? (
              <Spinner />
            ) : truncated() ? (
              t("rover-search-more", { count: hits().length })
            ) : hits().length ? (
              t("rover-search-results", { count: hits().length })
            ) : (
              t("rover-search-nothing")
            )
          }
        </view>
        <view class="text-sm">{t("rover-search-contents")}</view>
        <Switch label={t("rover-search-contents")} checked={contents} onChange={setContents} />
      </view>
      <view
        class="flex-col overflow-hidden grow min-h-0"
        onLayout={(_, h) => measure(h)}
        onScroll={(dy) => scroll((y) => Math.max(0, Math.min(hits().length * row - height(), y + dy)))}
      >
        <For
          each={() =>
            hits()
              .slice(first(), last())
              .map((hit, index) => ({ hit, index: index + first() }))
          }
          by={(h) => h.hit}
        >
          {(value) => {
            const hit = value().hit;
            return (
              <view
                class="absolute w-full px-2 items-center gap-3 rounded-[10px] hover:bg-hover"
                onClick={() => visit(hit)}
                style={() => ({
                  height: row,
                  y: value().index * row - offset(),
                  background: selected() === value().index ? colors.selected : undefined,
                })}
                accessibility={{ role: "button", label: hit.name }}
              >
                <view class="size-9 justify-center items-center">
                  {hit.thumbnail ? (
                    <image src={hit.thumbnail} class="size-9 rounded-[7px]" fit="cover" />
                  ) : (
                    <Icon
                      name={hit.directory ? "folder" : "text-x-generic"}
                      size={23}
                      color={hit.directory ? colors.accent : colors.muted}
                    />
                  )}
                </view>
                <view class="grow min-w-0 flex-col gap-1">
                  <view class="text-sm truncate">{hit.name}</view>
                  <view class="text-[13px] truncate text-muted">{hit.snippet || hit.path || label(app.current()!)}</view>
                </view>
                <IconButton icon="folder-open" label={t("rover-toolbar-parent")} onClick={() => visit(hit, true)} />
              </view>
            );
          }}
        </For>
      </view>
    </view>
  );
}
