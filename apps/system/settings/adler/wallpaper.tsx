import { currentWallpaper } from "./visual/desktop";
import { createMemo, createSignal, feed, post, type Accessor } from "@lantharos/adler";
import { colors, IconButton, t } from "@luft/porcelain";
import { segment } from "./controls";

interface Picture {
  name: string;
  path: string;
  group: string;
}

const library = feed<Picture[]>("wallpapers");

export function wallpaperName() {
  const path = currentWallpaper();
  return (
    library()?.find((picture) => picture.path === path)?.name ??
    path
      ?.split("/")
      .pop()
      ?.replace(/\.[^.]+$/, "") ??
    t("settings-page-wallpaper")
  );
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
      style={() => ({ height, pressed: { opacity: 0.76 }, borderColor: selected() ? colors.accent : "#00000000" })}
      onClick={() => post("settings.wallpaper", picture.path)}
      accessibility={() => ({ role: "button", label: picture.name, checked: selected() })}
    >
      <image class="w-full h-full rounded-[9px] bg-raised group-hover:opacity-85" src={picture.path} fit="cover" />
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
