import { createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";
import { Button, colors, ContextMenu, Icon, Section, Select, t, Tiles } from "@lantharos/kontur";
import { computer } from "../../shared/system";
import { themeFromWallpaper } from "../themes/page";
import type { Wallpaper, WallpaperGroup } from "./types";
import { displayShape, thumbnail } from "./picture";

const COLUMNS = 4;
const PAGE = 3 * COLUMNS;

interface PickProps {
  selected: Accessor<string>;
  choose: (path: string) => void;
}

function Tile({ item, selected, choose }: PickProps & { item: Wallpaper }) {
  const active = () => item.path === selected();
  const picture = thumbnail(item.path);
  const [width, resize] = createSignal(0);
  const [menu, open] = createSignal<{ x: number; y: number } | null>(null);
  return (
    <view
      class="group rounded-row bg-raised items-center justify-center overflow-hidden"
      style={() => ({ height: Math.round(width() / Math.max(displayShape(), 1.6)) })}
      onLayout={resize}
      onMenu={computer().preview ? undefined : (x, y) => open({ x, y })}
      onClick={() => choose(item.path)}
      accessibility={() => ({
        role: "radio",
        label: item.live ? t("settings-appearance-wallpaper-video", { name: item.name }) : item.name,
        checked: active(),
      })}
    >
      {() =>
        picture() ? (
          <image class="w-full h-full rounded-row group-hover:opacity-90" src={picture()![0]} fit="cover" />
        ) : (
          <Icon name="image" color={colors.muted} />
        )
      }
      {item.live && (
        <view class="absolute bottom-2 right-2 rounded-full size-6 bg-black/60 items-center justify-center">
          <Icon name="play" color="#ffffff" size={12} />
        </view>
      )}
      {() =>
        active() && (
          <view class="absolute inset-0 rounded-row" style={{ borderWidth: 3, borderColor: colors.accent }} />
        )
      }
      {() => {
        const at = menu();
        return (
          at && (
            <ContextMenu
              {...at}
              groups={[
                [
                  {
                    label: t("settings-themes-from-wallpaper"),
                    icon: "palette",
                    onClick: () => themeFromWallpaper(item.path),
                  },
                ],
              ]}
              onClose={() => open(null)}
            />
          )
        );
      }}
    </view>
  );
}

export function Library({ folders, ...pick }: PickProps & { folders: WallpaperGroup[] }) {
  const current = untrack(pick.selected);
  const holds = ({ wallpapers }: WallpaperGroup) => wallpapers.some(({ path }) => path === current);
  const initial = folders.find(holds) ?? folders[0]!;
  const [chosen, show] = createSignal(initial.path);
  const pictures = createMemo(() => folders.find(({ path }) => path === chosen())!.wallpapers);
  const [count, reveal] = createSignal(
    PAGE * Math.max(1, Math.ceil((initial.wallpapers.findIndex(({ path }) => path === current) + 1) / PAGE)),
  );
  return (
    <Section
      title={folders.length > 1 ? undefined : initial.name}
      action={
        folders.length > 1 && (
          <Select
            label={t("settings-page-wallpaper")}
            value={chosen}
            options={folders.map(({ path, name }) => [path, name] as const)}
            onChange={(path) => {
              reveal(PAGE);
              show(path);
            }}
          />
        )
      }
    >
      {() => (
        <Tiles columns={COLUMNS} narrowest={130}>
          {pictures()
            .slice(0, count())
            .map((item) => (
              <Tile item={item} {...pick} />
            ))}
        </Tiles>
      )}
      {() =>
        pictures().length > count() && (
          <view class="justify-center pt-1">
            <Button label={t("settings-more")} onClick={() => reveal(count() + PAGE)} />
          </view>
        )
      }
    </Section>
  );
}
