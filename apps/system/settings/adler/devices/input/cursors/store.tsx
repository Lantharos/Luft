import { after, batch, createEffect, createMemo, createSignal, onCleanup } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  Button,
  bytes,
  colors,
  Empty,
  Failure,
  Group,
  Icon,
  IconButton,
  Loading,
  localized,
  openDialog,
  PickerDialog,
  Row,
  SearchField,
  Segmented,
  t,
} from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import type { InstallState, Order, StoreItem, StorePage } from "../types";
import { cursorTheme, cursorThemes, useCursors } from "./page";

const archive = /\.(tar\.(gz|bz2|xz)|tgz|tbz2?|txz|tar|zip)$/i;
const orders = ["popular", "rating", "newest"] as const;
const progress = feed<[number, InstallState]>("settings.cursorProgress");
const compact = localized(
  (formats) => new Intl.NumberFormat(formats, { notation: "compact", maximumFractionDigits: 1 }),
);
const rating = localized(
  (formats) => new Intl.NumberFormat(formats, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
);
const label = (id: string) => t("settings-cursors-" + id);

function Entry({ item }: { item: StoreItem }) {
  const [installing, update] = createSignal(false);
  const [installed, remember] = createSignal("");
  const [preview, show] = createSignal("");
  if (item.preview) run<string>("thumbnail", item.preview, show, undefined, () => {});
  const available = createMemo(
    () =>
      installed() ||
      cursorThemes()?.find((theme) => item.files.some((file) => file.name.replace(archive, "") === theme.name))?.name,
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
  const get = () => {
    if (!item.files.length) return run("online", { id: item.id, token: null });
    if (item.files.length === 1) return install(item.files[0]!.index);
    openDialog((close) => (
      <PickerDialog
        title={t("settings-cursors-choose-download", { name: item.name })}
        value={() => null}
        options={item.files.map((file) => [file.index, file.name + " · " + bytes(file.size)] as const)}
        onChange={install}
        onClose={close}
      />
    ));
  };
  const received = () => {
    const report = progress();
    if (!installing() || report?.[0] !== item.id) return null;
    const { 1: state } = report;
    return state.state === "downloading" && state.total ? state.received / state.total : null;
  };
  return (
    <Row
      label={item.name}
      detail={[
        item.author,
        item.rating ? "★ " + rating().format(item.rating) : "",
        t("settings-cursors-downloads", { count: item.downloads, downloads: compact().format(item.downloads) }),
      ]
        .filter(Boolean)
        .join(" · ")}
      leading={
        <view class="w-[84px] h-14 my-1 shrink-0 rounded-small overflow-hidden bg-control justify-center items-center">
          {() =>
            preview() ? (
              <image class="w-full h-full rounded-small" src={preview()} fit="cover" />
            ) : (
              <Icon name="mouse-pointer-2" size={20} color={colors.muted} />
            )
          }
        </view>
      }
    >
      {() => {
        const theme = available();
        if (!theme)
          return (
            <Button
              label={label(item.files.length ? "get" : "view-online")}
              busy={() => installing() && received() === null}
              progress={received}
              onClick={get}
            />
          );
        if (cursorTheme() === theme) return <view class="text-body text-muted px-2">{label("in-use")}</view>;
        return <Button label={label("use")} onClick={() => useCursors(theme)} />;
      }}
    </Row>
  );
}

function Pages({ page, pages, turn }: { page: () => number; pages: () => number; turn: (next: number) => void }) {
  return () =>
    pages() > 1 && (
      <view class="gap-2 items-center justify-center">
        <IconButton icon="chevron-left" label={label("previous")} disabled={() => !page()} onClick={() => turn(page() - 1)} />
        <view class="text-body text-muted tabular-nums">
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

export function CursorStore() {
  const [search, type] = createSignal("");
  const [query, filter] = createSignal("");
  const [order, sort] = createSignal<Order>("popular");
  const [page, turn] = createSignal(0);
  const [result, display] = createSignal<StorePage | null>(null);
  const [failed, fail] = createSignal(false);
  let request = 0;
  const load = () => {
    const id = ++request;
    fail(false);
    display(null);
    run<StorePage>(
      "browse",
      { search: query(), order: order(), page: page() },
      (data) => {
        if (id === request) display(data);
      },
      undefined,
      () => {
        if (id === request) fail(true);
      },
    );
  };
  const submit = () => {
    const value = search().trim();
    if (value === query()) return;
    batch(() => {
      turn(0);
      filter(value);
    });
  };
  createEffect(() => {
    search();
    onCleanup(after(350, submit));
  });
  createEffect(load);
  return (
    <view class="flex-col gap-4">
      <view class="gap-3 items-center">
        <view class="grow w-0">
          <SearchField label={label("search")} value={search} onChange={type} onSubmit={submit} />
        </view>
        <Segmented
          label={label("order")}
          value={order}
          options={orders.map((id) => [id, label("order-" + id)] as const)}
          onChange={(next) =>
            batch(() => {
              turn(0);
              sort(next);
            })
          }
        />
      </view>
      {() => {
        if (failed()) return <Failure title={label("load-failed")} onRetry={load} />;
        const data = result();
        if (!data) return <Loading label={label("store")} />;
        if (!data.items.length)
          return (
            <Empty
              icon="mouse-pointer-2"
              title={query() ? t("settings-cursors-no-match", { query: query() }) : label("empty")}
            />
          );
        return (
          <Group>
            {data.items.map((item) => (
              <Entry item={item} />
            ))}
          </Group>
        );
      }}
      <Pages page={page} pages={() => result()?.pages ?? 0} turn={turn} />
    </view>
  );
}
