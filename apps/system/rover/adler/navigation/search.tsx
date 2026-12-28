import {
  after,
  batch,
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
  type Key,
} from "@lantharos/adler";
import { colors, Icon, Spinner, Switch, dialogOpen, focusSearch, t } from "@luft/porcelain";
import { EmptyState } from "../listing/empty.tsx";
import { fileColor, folderColor } from "../art.tsx";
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

function Filter(props: {
  name: string;
  icon: string;
  options: string[];
  value: Accessor<number>;
  set: (n: number) => void;
  narrow: Accessor<boolean>;
}) {
  const option = (index: number) => t("rover-search-" + props.name + "-" + props.options[index]);
  const [expanded, show] = createSignal(false);
  const [highlight, pick] = createSignal(0);
  function choose(index: number) {
    show(false);
    props.set(index);
  }
  function key({ key }: Key) {
    const count = props.options.length;
    if (key === "Escape") show(false);
    if (key === "Up") pick((highlight() + count - 1) % count);
    if (key === "Down") pick((highlight() + 1) % count);
    if (key === "Home") pick(0);
    if (key === "End") pick(count - 1);
    if (key === "Return" || key === "KP_Enter") choose(highlight());
  }
  return (
    <view
      class="items-center min-w-0 gap-2 rounded-[10px] h-[33px] px-2.5 hover:bg-hover"
      style={() => ({ background: expanded() || props.value() ? colors.selected : colors.raised })}
      onClick={() => {
        pick(props.value());
        show(!expanded());
      }}
      accessibility={() => ({ role: "button", label: t("rover-search-" + props.name) + " " + option(props.value()) })}
    >
      {() => !props.narrow() && <Icon name={props.icon} size={15} color={colors.muted} />}
      <view class="min-w-0 truncate text-[13px]">{() => option(props.value())}</view>
      <Icon name="go-down" size={13} color={colors.muted} />
      {() =>
        expanded() && (
          <popup
            side="bottom"
            align="start"
            gap={5}
            class="w-[188px] flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
            style={{ borderWidth: 1, borderColor: colors.line }}
            onClose={() => show(false)}
            onKey={key}
          >
            {props.options.map((_, i) => (
              <view
                class="items-center h-[33px] rounded-[9px] px-2.5 gap-2"
                style={() => ({ background: highlight() === i ? colors.selected : undefined })}
                accessibility={{ role: "menuitem", label: option(i), checked: props.value() === i }}
                onClick={() => choose(i)}
                onHover={(over) => {
                  if (over) pick(i);
                }}
              >
                <view class="grow min-w-0 truncate text-sm">{option(i)}</view>
                {props.value() === i && <Icon name="check" size={15} />}
              </view>
            ))}
          </popup>
        )
      }
    </view>
  );
}

export function SearchResults({ app }: { app: Browser }) {
  const text = app.query;
  const [narrow, resize] = createSignal(false);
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
  const row = 56;
  const first = createMemo(() => Math.floor(offset() / row));
  const last = createMemo(() => Math.ceil((offset() + height()) / row));
  const ready = () => !!(text().trim() || kind() || period() || size());
  const count = () => t(truncated() ? "rover-search-more" : "rover-search-results", { count: hits().length });
  const reset = () =>
    batch(() => {
      setKind(0);
      setPeriod(0);
      setSize(0);
      setContents(false);
      app.search("");
      focusSearch(true);
    });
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
    const page = result();
    if (page?.id !== id) return;
    setHits((list) => list.concat(page.items));
    setBusy(!page.done);
    setTruncated(page.truncated);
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
    if ((key.key === "Return" || key.key === "KP_Enter") && !key.repeat) {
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
    <view class="flex-col grow min-h-0 min-w-0 px-5 pb-3" onLayout={(w) => resize(w < 490)}>
      <view class="items-center gap-3 shrink-0 mx-1 mt-1">
        <view class="grow min-w-0 truncate text-[19px] font-semibold" accessibility={{ role: "heading" }}>
          {() => (narrow() && hits().length ? count() : t("rover-search-title", { folder: label(app.current()!) }))}
        </view>
        <view class="min-w-0 truncate text-[13px]">{t("rover-search-contents")}</view>
        <Switch label={t("rover-search-contents")} checked={contents} onChange={setContents} />
      </view>
      <view class="gap-2 items-center shrink-0 mt-3 mb-3 mx-1">
        <Filter icon="files" name="kind" options={kinds} value={kind} set={setKind} narrow={narrow} />
        <Filter icon="calendar" name="modified" options={periods} value={period} set={setPeriod} narrow={narrow} />
        <Filter icon="drive-harddisk" name="size" options={sizes} value={size} set={setSize} narrow={narrow} />
        <view class="grow min-w-0" />
        {() => busy() && <Spinner />}
        {() => !narrow() && hits().length > 0 && <view class="min-w-0 truncate text-[13px] text-muted">{count}</view>}
      </view>
      <view class="h-px bg-line mx-1 mb-1.5 shrink-0" />
      <view
        class="flex-col overflow-hidden grow min-h-0"
        onLayout={(_, h) => measure(h)}
        onScroll={(dy) => scroll((y) => Math.max(0, Math.min(hits().length * row - height(), y + dy)))}
        style={() => ({
          scrollFade: [Math.min(14, offset()), Math.min(14, Math.max(0, hits().length * row - height() - offset()))],
        })}
      >
        {() =>
          !busy() &&
          !hits().length &&
          (ready() ? (
            <EmptyState icon="search" title={t("rover-search-nothing")} action={t("rover-empty-clear-search")} run={reset} />
          ) : (
            <EmptyState icon="search" title={t("rover-search-start")} />
          ))
        }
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
            const path = hit.path || label(app.current()!);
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
                <view class="size-10 shrink-0 justify-center items-center">
                  {hit.thumbnail ? (
                    <image src={hit.thumbnail} class="size-10 rounded-[7px]" fit="cover" />
                  ) : (
                    <Icon
                      name={hit.directory ? "folder" : "text-x-generic"}
                      size={28}
                      color={hit.directory ? folderColor : fileColor}
                    />
                  )}
                </view>
                <view class="grow min-w-0 flex-col gap-1">
                  <view class="text-[14.5px] truncate">{hit.name}</view>
                  {hit.snippet && <view class="text-[13px] truncate text-muted">{hit.snippet}</view>}
                </view>
                <view
                  class="items-center gap-2 min-w-0 px-2.5 h-8 rounded-lg hover:bg-hover"
                  style={{ maxWidth: "42%" }}
                  accessibility={{ role: "button", label: t("rover-toolbar-parent") + " " + path }}
                  onClick={() => visit(hit, true)}
                >
                  <Icon name="folder-open" size={15} color={colors.muted} />
                  <view class="text-[13px] min-w-0 truncate text-muted">{path}</view>
                </view>
              </view>
            );
          }}
        </For>
      </view>
    </view>
  );
}
