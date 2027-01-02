import { createMemo, createSignal, createTask, type Child } from "@lantharos/adler";
import {
  Button,
  colors,
  Empty,
  IconButton,
  Loading,
  NavTile,
  PictureTile,
  Sections,
  Segmented,
  SelectTile,
  t,
  Tiles,
  type PlainMessageId,
} from "@lantharos/kontur";
import {
  addWallpapers,
  computer,
  hardware,
  openWallpapers,
  pickWallpaper,
  policy,
  useWallpaper,
  wallpapers,
  type WallpaperGroup,
  type WallpaperSide,
} from "../../commands";
import { toggleTile } from "../../shared/controls";
import { Managed } from "../../shared/managed";
import type { Ending } from "../../shared/messages";
import { change, read } from "../../shared/settings";
import { themeFromWallpaper } from "../themes/page";
import { Library } from "./library";
import { Picture, suffix } from "./picture";

const MANY_TIMES_A_DAY = [5, 15, 60, 180, 1440];
const fits = [
  ["zoom", "fill"],
  ["scaled", "fit"],
  ["centered", "center"],
  ["stretched", "stretch"],
  ["wallpaper", "tile"],
  ["spanned", "span"],
] as const;
const modes = [
  ["both", "settings-wallpaper-both"],
  ["light", "settings-appearance-style-light"],
  ["dark", "settings-appearance-style-dark"],
] as const;

const label = <Id extends Ending<"settings-appearance-wallpaper-">>(id: Id) =>
  t(`settings-appearance-wallpaper-${id}` as PlainMessageId);

function every(minutes: number) {
  return minutes < 60
    ? t("settings-appearance-wallpaper-shuffle-minutes", { minutes })
    : t("settings-appearance-wallpaper-shuffle-hours", { hours: minutes / 60 });
}

type Fit = (typeof fits)[number][0];

const PAPER = { light: "#00000026", dark: "#ffffff33" };
const [ACROSS, DOWN] = [54, 34];
const sizes: Record<Exclude<Fit, "wallpaper">, [width: number, height: number]> = {
  zoom: [ACROSS, ACROSS],
  scaled: [DOWN, DOWN],
  centered: [18, 18],
  stretched: [ACROSS, DOWN],
  spanned: [ACROSS * 2 + 4, ACROSS * 2 + 4],
};

/** A square picture with something round in it, on a wide display. */
function Fitted({ fit, selected }: { fit: Fit; selected: () => boolean }) {
  const ink = () => (selected() ? colors.accent : colors.text);
  const picture = (width: number, height: number) => (
    <view class="shrink-0 items-center justify-center" style={{ width, height, background: PAPER }}>
      <view
        style={() => ({ round: true, width: width * 0.56, height: height * 0.56, radius: 99, background: ink() })}
      />
    </view>
  );
  const display = (width: number, content: Child) => (
    <view
      class="relative overflow-hidden items-center justify-center bg-control"
      style={{ width, height: DOWN, radius: 5 }}
    >
      {content}
    </view>
  );
  if (fit === "wallpaper")
    return display(
      ACROSS,
      <view class="flex-wrap shrink-0" style={{ width: ACROSS + 4, gap: 2 }}>
        {Array.from({ length: 8 }, () => picture(13, 16))}
      </view>,
    );
  const [width, height] = sizes[fit];
  if (fit !== "spanned") return display(ACROSS, picture(width, height));
  return (
    <view class="gap-1">
      {[1, -1].map((side) =>
        display(
          30,
          <view class="absolute" style={{ inset: [null, null, null, side > 0 ? 0 : -34] }}>
            {picture(64, 34)}
          </view>,
        ),
      )}
    </view>
  );
}

function shuffle(folders: WallpaperGroup[]) {
  const folder = () => read("luft.wallpaper-shuffle");
  const next = () => change({ "luft.wallpaper-shuffled": 0 });
  return [
    <SelectTile
      icon="shuffle"
      label={label("shuffle")}
      value={folder}
      options={[["", label("shuffle-off")] as const, ...folders.map(({ path, name }) => [path, name] as const)]}
      onChange={(path) => change({ "luft.wallpaper-shuffle": path, ...(path && { "luft.wallpaper-shuffled": 0 }) })}
    />,
    folder() && (
      <SelectTile
        icon="clock"
        label={label("shuffle-every")}
        value={() => read("luft.wallpaper-shuffle-every")}
        options={MANY_TIMES_A_DAY.map((minutes) => [minutes, every(minutes)] as const)}
        onChange={(minutes) => change({ "luft.wallpaper-shuffle-every": minutes })}
      />
    ),
    folder() && <NavTile icon="skip-forward" label={label("shuffle-next")} trailing={false} onClick={next} />,
  ];
}

/** Pictures from anywhere on the computer. */
function Bring({ choose }: { choose: (path: string) => void }) {
  const picking = createTask(async () => {
    const picked = await pickWallpaper();
    if (picked) choose(picked);
  });
  const adding = createTask(addWallpapers);
  return (
    <view class="items-center gap-2">
      <Button
        label={t("settings-wallpaper-choose")}
        busy={picking.busy}
        disabled={adding.busy}
        onClick={() => void picking.run()}
      />
      <Button label={label("add")} busy={adding.busy} disabled={picking.busy} onClick={() => void adding.run()} />
      <IconButton icon="folder-open" label={label("folder")} onClick={() => void openWallpapers()} />
    </view>
  );
}

export function WallpaperPage() {
  const { preview } = computer();
  const [side, show] = createSignal<WallpaperSide>("both");
  const selected = createMemo(
    () => read(`luft.live-wallpaper${suffix(side())}`) || read(`background.picture-uri${suffix(side())}`),
  );
  const locked = createMemo(() => policy().appearance.wallpaper !== null);
  const choose = (path: string) => void useWallpaper(path, side());
  return (
    <Sections>
      <view class="flex-col items-center gap-3">
        {() => selected() && <Picture path={selected()!} side={side} locked={locked()} />}
        <Segmented
          label={t("settings-wallpaper-for")}
          value={side}
          options={modes.map(([id, title]) => [id, t(title)] as const)}
          onChange={show}
        />
      </view>
      {() => {
        const collection = wallpapers();
        if (collection === undefined) return <Loading label={t("settings-page-wallpaper")} />;
        if (!collection) return <view class="text-body text-muted px-4">{t("settings-change-failed")}</view>;
        const { folder, wallpapers: own, groups, system } = collection;
        const managed = policy().appearance.wallpaper !== null;
        const folders = [
          ...(own.length ? [{ name: label("yours"), path: folder, wallpapers: own }] : []),
          ...groups,
          ...system,
        ];
        return (
          <>
            {managed ? (
              <view class="justify-center">
                <Managed />
              </view>
            ) : (
              <view class="flex-col gap-3">
                {folders.length ? (
                  <Library folders={folders} selected={selected} choose={choose} />
                ) : (
                  <Empty icon="image" title={label("empty")} />
                )}
                {!preview && <Bring choose={choose} />}
              </view>
            )}
            {() => (
              <view class="flex-col gap-2">
                <PictureTile
                  label={label("fit-title")}
                  value={() => read("background.picture-options") as Fit}
                  options={fits.map(([id, name]) => [id, label(name)] as const)}
                  onChange={(fit) => change({ "background.picture-options": fit })}
                  picture={(fit, selected) => <Fitted fit={fit} selected={selected} />}
                />
                <Tiles fill>
                  {[
                    ...(!managed && folders.length ? shuffle(folders) : []),
                    hardware()?.battery &&
                      toggleTile(
                        "luft.live-wallpaper-on-battery",
                        "settings-appearance-wallpaper-battery",
                        "battery-medium",
                      ),
                    !preview && selected() && (
                      <NavTile
                        icon="palette"
                        label={t("settings-themes-from-wallpaper")}
                        onClick={() => themeFromWallpaper(selected()!)}
                      />
                    ),
                  ]}
                </Tiles>
              </view>
            )}
          </>
        );
      }}
    </Sections>
  );
}
