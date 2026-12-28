import { app, createMemo, createSignal, feed, For, post, type Accessor } from "@lantharos/adler";
import { colors, Icon, IconButton, t } from "@luft/porcelain";
import { read, segment } from "./controls";

interface Picture {
  name: string;
  path: string;
  group: string;
}

const library = feed<Picture[]>("wallpapers");

export function currentWallpaper() {
  const suffix = read("interface.color-scheme") === "prefer-dark" ? "-dark" : "";
  return read<string>("background.picture-uri" + suffix) || null;
}

export function Desktop(props: { open?: () => void; compact?: boolean }) {
  const path = createMemo(currentWallpaper);
  const pinned = createMemo(() =>
    read<string[]>("luft.favorite-apps")
      .slice(0, 6)
      .map((id) => app(id))
      .filter((info) => info.file && info.icon)
      .slice(0, 5),
  );
  const visible = createMemo(() => read<boolean>("luft.taskbar-shown"));
  const showApps = createMemo(() => read<boolean>("luft.taskbar-show-pinned"));
  return (
    <view
      class="relative items-center justify-center bg-raised rounded-[14px] overflow-hidden group"
      style={{ grow: 1.35, width: 0 }}
      onClick={props.open}
      accessibility={
        props.open
          ? { role: "button", label: t("settings-page-wallpaper") }
          : { role: "image", label: t("settings-taskbar-preview") }
      }
    >
      {() =>
        path() ? (
          <image class="absolute inset-0 w-full h-full rounded-[14px] group-hover:opacity-90" src={path()!} fit="cover" />
        ) : (
          <Icon name="image" size={42} color={colors.muted} />
        )
      }
      {() =>
        !props.compact &&
        visible() && (
          <view class="absolute bottom-2 bg-black/50 rounded-[8px] h-6 px-2 items-center gap-1.5">
            <Icon name="layout-grid" size={11} color="#ffffff" />
            {() =>
              showApps() && (
                <For each={pinned} by={(info) => info.id}>
                  {(info) => <image src={() => info().icon} class="size-4" />}
                </For>
              )
            }
          </view>
        )
      }
    </view>
  );
}

function samples(all: Picture[]) {
  const curated = ["Night", "Glass", "Dusk", "Paper", "Inversion", "Stack"];
  const priority = curated.flatMap((name) => all.filter((picture) => picture.name === name));
  const selected = all.find((item) => item.path === currentWallpaper());
  if (selected && !priority.includes(selected)) priority.unshift(selected);
  return [...new Set([...priority, ...all])].slice(0, 6);
}

function grid(pictures: Picture[], columns: number, height: number) {
  const path = createMemo(currentWallpaper);
  return (
    <view class="flex-col gap-1">
      {Array.from({ length: Math.ceil(pictures.length / columns) }, (_, row) => {
        const start = row * columns;
        return (
          <view class="gap-1">
            {Array.from({ length: columns }, (_, col) => {
              const item = pictures[start + col];
              return item ? <Tile picture={item} path={path} height={height} /> : <view class="w-0 grow" />;
            })}
          </view>
        );
      })}
    </view>
  );
}

function Tile({ picture, path, height }: { picture: Picture; path: Accessor<string | null>; height: number }) {
  const selected = () => path() === picture.path;
  return (
    <view
      class="group grow w-0 rounded-[13px] border-[2px] p-0.5"
      style={() => ({ height, borderColor: selected() ? colors.accent : "#00000000" })}
      onClick={() => post("settings.wallpaper", picture.path)}
      accessibility={() => ({ role: "button", label: picture.name, checked: selected() })}
    >
      <image class="w-full h-full rounded-[9px] bg-raised group-hover:opacity-85" src={picture.path} fit="cover" />
    </view>
  );
}

export function Preview(props: { open: () => void }) {
  const pictures = samples(library()!);
  return (
    <view class="h-[222px] gap-6 mb-[15px]">
      <Desktop open={pictures.length ? props.open : undefined} />
      {pictures.length > 0 && (
        <view class="w-0 grow flex-col justify-center gap-2">
          <view class="items-center justify-between pl-1">
            <view class="font-semibold text-[17px] text-text">{t("settings-page-wallpaper")}</view>
            <view
              class="items-center gap-1 rounded-lg hover:bg-hover px-2 h-8"
              onClick={props.open}
              accessibility={{ role: "button", label: t("settings-wallpaper-see-all") }}
            >
              <view class="text-sm font-medium text-muted">{t("settings-wallpaper-see-all")}</view>
              <Icon name="chevron-right" color={colors.muted} size={13} />
            </view>
          </view>
          {grid(pictures, 3, 75)}
        </view>
      )}
    </view>
  );
}

export function Gallery() {
  const pictures = library()!;
  if (!pictures.length) return <view class="text-muted text-sm">{t("settings-no-wallpapers")}</view>;
  const groups = [...new Set(pictures.map((item) => item.group))];
  const selected = pictures.find((item) => item.path === currentWallpaper());
  const [group, setGroup] = createSignal(selected?.group ?? groups[0]!);
  const chosen = createMemo(() => pictures.filter((item) => item.group === group()));
  const perPage = 12;
  const [page, setPage] = createSignal(selected ? Math.floor(chosen().indexOf(selected) / perPage) : 0);
  const count = createMemo(() => Math.ceil(chosen().length / perPage));
  return (
    <view class="gap-3 flex-col">
      {segment(
        "settings-page-wallpaper",
        group,
        groups.map((name) => [name, name]),
        (value) => {
          setPage(0);
          setGroup(String(value));
        },
      )}
      {() => grid(chosen().slice(page() * perPage, (page() + 1) * perPage), 4, 114)}
      {() =>
        count() > 1 && (
          <view class="gap-3 items-center justify-center">
            <IconButton
              icon="chevron-left"
              label={t("settings-cursors-previous")}
              disabled={() => page() === 0}
              onClick={() => setPage((p) => p - 1)}
            />
            <view class="text-sm text-muted tabular-nums">{() => page() + 1 + " / " + count()}</view>
            <IconButton
              icon="chevron-right"
              label={t("settings-cursors-next")}
              disabled={() => page() + 1 === count()}
              onClick={() => setPage((p) => p + 1)}
            />
          </view>
        )
      }
    </view>
  );
}
