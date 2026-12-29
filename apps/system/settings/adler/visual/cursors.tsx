import { after, batch, createEffect, createMemo, createSignal, feed, onCleanup } from "@lantharos/adler";
import { Button, Icon, IconButton, TextField, bytes, colors, formats, percent, t } from "@luft/porcelain";
import type { CursorTheme, InstallState, Order, StoreItem, StorePage } from "../../src/lib/bindings";
import { confirm, loading, run } from "../connections/common";
import { Group, change, read, segments, toggle } from "../controls";
import type { Navigation } from "../pages";
import { chooseOption, computer, empty } from "../sections/shared";
import { CursorSize } from "./accessibility";
import { NavTile } from "./navigation";

const themes = feed<CursorTheme[] | null>("settings.cursors");
const progress = feed<[number, InstallState]>("settings.cursorProgress");
const current = () => read<string>("interface.cursor-theme");
const select = (name: string) => change({ "interface.cursor-theme": name });
const label = (id: string) => t("settings-cursors-" + id);

export function pagination(page: () => number, pages: () => number, turn: (next: number) => void) {
  return () =>
    pages() > 1 && (
      <view class="gap-2 items-center justify-center">
        <IconButton
          icon="chevron-left"
          label={label("previous")}
          disabled={() => !page()}
          onClick={() => turn(page() - 1)}
        />
        <view class="text-sm text-muted tabular-nums">
          {() => t("settings-cursors-page", { page: page() + 1, pages: pages() })}
        </view>
        <IconButton
          icon="chevron-right"
          label={label("next")}
          disabled={() => page() + 1 >= pages()}
          onClick={() => turn(page() + 1)}
        />
      </view>
    );
}

function Theme({ theme }: { theme: CursorTheme }) {
  const [preview, show] = createSignal("");
  const active = () => current() === theme.name;
  const remove = () =>
    confirm(
      t("settings-cursors-remove-title", { theme: theme.title }),
      label("remove-description"),
      label("remove"),
      "remove",
      theme.name,
    );
  if (!computer().preview) run<string>("preview", { path: theme.path }, show, undefined, () => {});
  return (
    <view
      class="grow w-0 flex-col rounded-[16px] border-[2px] bg-raised"
      style={() => ({ borderColor: active() ? colors.accent : "#00000000" })}
    >
      <view
        class="flex-col items-center px-3 pb-3 pt-4 gap-2 rounded-[14px] hover:bg-hover"
        accessibility={() => ({ role: "button", label: theme.title, checked: active() })}
        onClick={() => select(theme.name)}
      >
        <view class="w-full h-10 justify-center items-center">
          {() =>
            preview() ? (
              <image class="w-full h-10" fit="contain" src={preview()} />
            ) : (
              <Icon name="mouse-pointer-2" size={28} />
            )
          }
        </view>
        <view class="text-sm font-medium truncate text-center">{theme.title}</view>
      </view>
      {theme.removable && !computer().preview && (
        <view class="absolute top-0 right-0">
          <IconButton icon="x" label={t("settings-cursors-remove-theme", { theme: theme.title })} onClick={remove} />
        </view>
      )}
    </view>
  );
}

export function Cursors({ open, visible }: Navigation) {
  const [width, resize] = createSignal(640);
  const [offset, turn] = createSignal<number | null>(null);
  const columns = () => (width() >= 585 ? 3 : width() >= 360 ? 2 : 1);
  const count = () => columns() * 2;
  const pages = () => Math.ceil((themes()?.length ?? 0) / count());
  const page = createMemo(() =>
    Math.max(
      0,
      Math.min(
        pages() - 1,
        offset() ?? Math.floor((themes()?.findIndex((item) => item.name === current()) ?? 0) / count()),
      ),
    ),
  );

  return (
    <>
      <view class="flex-col gap-2" onLayout={(w) => resize(w)}>
        {() => {
          const list = themes();
          if (list === undefined) return loading();
          if (!list) return empty("mouse-pointer-2", "settings-cursors-load-failed");
          const shown = list.slice(page() * count(), (page() + 1) * count());
          const perRow = columns();
          return Array.from({ length: Math.ceil(shown.length / perRow) }, (_, i) => (
            <view class="gap-2">
              {Array.from({ length: perRow }, (_, j) => {
                const theme = shown[i * perRow + j];
                return theme ? <Theme theme={theme} /> : <view class="grow w-0" />;
              })}
            </view>
          ));
        }}
      </view>
      {pagination(page, pages, turn)}
      {!computer().preview && (
        <view class="gap-2 mt-3 flex-wrap">
          {visible("cursorStore") && (
            <NavTile icon="download" title={label("get-more")} onClick={() => open("cursorStore")} />
          )}
          <NavTile icon="folder-open" title={label("folder")} onClick={() => run("folder", { token: null })} />
        </view>
      )}
      <CursorSize />
      <Group spaced>
        {toggle("luft.shake-to-find-pointer", "settings-accessibility-shake-pointer")}
        {toggle("interface.locate-pointer", "settings-accessibility-locate-pointer")}
      </Group>
    </>
  );
}

const archive = /\.(tar\.(gz|bz2|xz)|tgz|tbz2?|txz|tar|zip)$/i;
const count = new Intl.NumberFormat(formats, { notation: "compact", maximumFractionDigits: 1 });
const rating = new Intl.NumberFormat(formats, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function StoreEntry({ item }: { item: StoreItem }) {
  const [installing, update] = createSignal(false);
  const [installed, remember] = createSignal("");
  const [preview, show] = createSignal("");
  if (item.preview) run<string>("thumbnail", item.preview, show, undefined, () => {});
  const available = createMemo(
    () =>
      installed() ||
      themes()?.find((theme) => item.files.some((file) => file.name.replace(archive, "") === theme.name))?.name,
  );
  const install = (file: number) => {
    update(true);
    run<string[]>(
      "install",
      { id: item.id, file },
      (names) => remember(names[0] ?? ""),
      () => update(false),
    );
  };
  const choose = () => {
    if (!item.files.length) return run("online", { id: item.id, token: null });
    if (item.files.length === 1) return install(item.files[0]!.index);
    chooseOption(
      t("settings-cursors-choose-download", { name: item.name }),
      item.files.map((file) => ({ id: file.index, label: file.name + " · " + bytes(file.size) })),
      () => null,
      install,
    );
  };
  return (
    <view class="gap-3 items-center py-2">
      <view class="w-[92px] h-16 rounded-[11px] overflow-hidden bg-raised justify-center items-center">
        {() =>
          preview() ? (
            <image class="w-full h-full rounded-[11px]" src={preview()} fit="cover" />
          ) : (
            <Icon name="mouse-pointer-2" size={20} color={colors.muted} />
          )
        }
      </view>
      <view class="flex-col gap-1 grow min-w-0">
        <view class="font-medium truncate">{item.name}</view>
        <view class="text-[13px] text-muted truncate">
          {[
            item.author,
            item.rating ? "★ " + rating.format(item.rating) : "",
            t("settings-cursors-downloads", { count: item.downloads, downloads: count.format(item.downloads) }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </view>
      </view>
      {() => {
        const theme = available();
        if (installing()) {
          const report = progress();
          const state = report?.[0] === item.id ? report[1] : null;
          const value = state?.state === "downloading" && state.total ? percent(state.received / state.total) : "";
          return <Button label={value || label("get")} busy onClick={choose} />;
        }
        if (!theme) return <Button label={label(item.files.length ? "get" : "view-online")} onClick={choose} />;
        if (current() === theme) return <view class="text-sm text-muted">{label("in-use")}</view>;
        return <Button label={label("use")} onClick={() => select(theme)} />;
      }}
    </view>
  );
}

export function CursorStore() {
  const [search, type] = createSignal("");
  const [query, filter] = createSignal("");
  const [order, sort] = createSignal<Order>("popular");
  const [page, turn] = createSignal(0);
  const [result, display] = createSignal<StorePage | null>(null);
  const [failed, error] = createSignal("");
  let request = 0;
  const load = () => {
    const id = ++request;
    error("");
    display(null);
    run<StorePage>(
      "browse",
      { search: query(), order: order(), page: page() },
      (data) => {
        if (id === request) display(data);
      },
      undefined,
      (problem) => {
        if (id === request) error(problem);
      },
    );
  };
  createEffect(() => {
    const value = search().trim();
    onCleanup(
      after(350, () => {
        if (value !== query()) {
          batch(() => {
            turn(0);
            filter(value);
          });
        }
      }),
    );
  });
  createEffect(load);
  return (
    <view class="flex-col gap-3">
      <view class="gap-2 items-center flex-wrap">
        <view class="grow min-w-[170px]">
          <TextField
            label={label("search")}
            value={search}
            onChange={type}
            leading={<Icon name="search" color={colors.muted} />}
          />
        </view>
        {segments(
          label("order"),
          order,
          ["popular", "rating", "newest"].map((id) => [id, label("order-" + id)]),
          (id) => {
            batch(() => {
              turn(0);
              sort(id as Order);
            });
          },
        )}
      </view>
      {pagination(page, () => result()?.pages ?? 0, turn)}
      {() => {
        if (failed())
          return empty(
            "download",
            "settings-cursors-load-failed",
            <Button label={label("try-again")} onClick={load} />,
          );
        const data = result();
        if (!data) return loading();
        if (!data.items.length)
          return (
            <view class="text-sm text-muted">
              {query() ? t("settings-cursors-no-match", { query: query() }) : label("empty")}
            </view>
          );
        return data.items.map((item) => <StoreEntry item={item} />);
      }}
    </view>
  );
}
