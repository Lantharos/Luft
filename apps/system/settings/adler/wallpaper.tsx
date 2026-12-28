import { Desktop, currentWallpaper } from "./visual/desktop";
import { createMemo, createSignal, feed, post, type Accessor } from "@lantharos/adler";
import { colors, Icon, IconButton, t } from "@luft/porcelain";
import { segment } from "./controls";

interface Picture {
  name: string;
  path: string;
  group: string;
}

const library = feed<Picture[]>("wallpapers");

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
