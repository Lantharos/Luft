import {
  after,
  batch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  createResource,
  createTask,
} from "@lantharos/adler";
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
import {
  browseCursors,
  cursorThemes,
  cursorThumbnail,
  installCursors,
  openStorePage,
  type Order,
  type StoreItem,
} from "../../../commands";
import { cursorTheme, useCursors } from "./page";

const archive = /\.(tar\.(gz|bz2|xz)|tgz|tbz2?|txz|tar|zip)$/i;
const orders = ["popular", "rating", "newest"] as const;
const compact = localized(
  (formats) => new Intl.NumberFormat(formats, { notation: "compact", maximumFractionDigits: 1 }),
);
const rating = localized(
  (formats) => new Intl.NumberFormat(formats, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
);

function Entry({ item }: { item: StoreItem }) {
  const [installed, remember] = createSignal("");
  const [received, hear] = createSignal<number | null>(null);
  const preview = createResource(
    () => item.preview,
    (url) => cursorThumbnail(url).catch(() => ""),
  );
  const installing = createTask(async (file: number) => {
    hear(null);
    const names = await installCursors(item.id, file, (state) =>
      hear(state.state === "downloading" && state.total ? state.received / state.total : null),
    );
    remember(names[0] ?? "");
  });
  const available = createMemo(
    () =>
      installed() ||
      cursorThemes()?.find((theme) => item.files.some((file) => file.name.replace(archive, "") === theme.name))?.name,
  );
  const install = (file: number) => void installing.run(file);
  const get = () => {
    if (!item.files.length) return void openStorePage(item.id);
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
              <image class="w-full h-full rounded-small" src={preview()!} fit="cover" />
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
              label={t(item.files.length ? "settings-cursors-get" : "settings-cursors-view-online")}
              busy={() => installing.busy() && received() === null}
              progress={() => (installing.busy() ? received() : null)}
              onClick={get}
            />
          );
        if (cursorTheme() === theme)
          return <view class="text-body text-muted px-2">{t("settings-cursors-in-use")}</view>;
        return <Button label={t("settings-cursors-use")} onClick={() => useCursors(theme)} />;
      }}
    </Row>
  );
}

function Pages({ page, pages, turn }: { page: () => number; pages: () => number; turn: (next: number) => void }) {
  return () =>
    pages() > 1 && (
      <view class="gap-2 items-center justify-center">
        <IconButton
          icon="chevron-left"
          label={t("settings-cursors-previous")}
          disabled={() => !page()}
          onClick={() => turn(page() - 1)}
        />
        <view class="text-body text-muted tabular-nums">
          {() => t("settings-cursors-page", { page: page() + 1, pages: pages() })}
        </view>
        <IconButton
          icon="chevron-right"
          label={t("settings-cursors-next")}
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
  const result = createResource(
    () => ({ search: query(), order: order(), page: page() }),
    ({ search, order, page }) => browseCursors(search, order, page),
  );
  const { error } = result;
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
  return (
    <view class="flex-col gap-4">
      <view class="gap-3 items-center">
        <view class="grow w-0">
          <SearchField label={t("settings-cursors-search")} value={search} onChange={type} onSubmit={submit} />
        </view>
        <Segmented
          label={t("settings-cursors-order")}
          value={order}
          options={orders.map((id) => [id, t(`settings-cursors-order-${id}`)] as const)}
          onChange={(next) =>
            batch(() => {
              turn(0);
              sort(next);
            })
          }
        />
      </view>
      {() => {
        if (error() && !result.loading())
          return <Failure title={t("settings-cursors-load-failed")} onRetry={result.reload} />;
        const data = result();
        if (!data) return <Loading label={t("settings-cursors-store")} />;
        if (!data.items.length)
          return (
            <Empty
              icon="mouse-pointer-2"
              title={query() ? t("settings-cursors-no-match", { query: query() }) : t("settings-cursors-empty")}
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
