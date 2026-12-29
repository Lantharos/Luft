import { createEffect, createMemo, createSignal, feed, onKey, post, untrack, type Accessor } from "@lantharos/adler";
import { Button, colors, dialogOpen, Icon, IconButton, t, textFocused } from "@luft/porcelain";
import type { Focus, Library, Wallpaper, WallpaperGroup } from "../src/lib/bindings";
import { loading, run } from "./connections/common";
import { Group, change, read, row, segments, toggle } from "./controls";
import { dropdown } from "./devices/dropdown";
import type { DisplayState } from "./sections/displays";
import { computer, edit, hardware, navigation } from "./sections/shared";
import { currentWallpaper } from "./visual/desktop";
import { pagination } from "./visual/cursors";

const state = feed<[boolean, Library] | null>("wallpapers");
const displays = feed<DisplayState | null>("settings.display");
const label = (id: string) => t("settings-appearance-wallpaper-" + id);
const target = (mode: string) => (mode === "both" ? read("interface.color-scheme") === "prefer-dark" : mode === "dark");
const suffix = (mode: string) => (target(mode) ? "-dark" : "");
const effective = (mode: string) =>
  read<string>("luft.live-wallpaper" + suffix(mode)) || read<string>("background.picture-uri" + suffix(mode));
const fit = () => read<string>("background.picture-options");
const position = (mode: string) => read<Focus>("luft.wallpaper-focus" + suffix(mode));

export function wallpaperName(path = currentWallpaper()) {
  return (
    path
      ?.split("/")
      .pop()
      ?.replace(/\.[^.]+$/, "")
      .replace(/[-_]/g, " ") ?? t("settings-page-wallpaper")
  );
}

function shape() {
  const head = displays()?.[2].find((head) => head[2]);
  const mode = head?.[5].find((m) => m[5]);
  if (!head || !mode) return 16 / 10;
  return head[4][3] % 2 ? mode[2] / mode[1] : mode[1] / mode[2];
}

type Sample = [string, number, number];
function preview(path: string) {
  const [source, show] = createSignal<Sample | null>(null);
  run<Sample>("preview", path, show, undefined, () => show(null));
  return source;
}

function Picture({ path, mode, locked }: { path: string; mode: Accessor<string>; locked: boolean }) {
  const source = preview(path);
  const [width, resize] = createSignal(432);
  const [draft, set] = createSignal<Focus | null>(null);
  const height = () => Math.round(width() / shape());
  const overflow = createMemo<Focus>(() => {
    const sample = source();
    if (!sample || fit() !== "zoom") return [0, 0];
    const aspect = sample[1] / sample[2];
    return [Math.max(0, height() * aspect - width()), Math.max(0, width() / aspect - height())];
  });
  const movable = () => !locked && overflow().some((v) => v > 1);
  const shown = () => draft() ?? position(mode());
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const save = (next: Focus) => {
    const [x, y] = position(mode());
    if (next[0] !== x || next[1] !== y)
      post("settings.wallpaper", { mode: mode(), path, position: next, reposition: true });
    set(null);
  };
  let start: Focus = [0.5, 0.5];
  let active = false;
  onKey((key) => {
    if (!active || key.alt || textFocused() || dialogOpen() || !movable()) return;
    const [dx, dy] = overflow();
    const [x, y] = shown();
    const step = (negative: string, positive: string) =>
      key.key === negative ? 0.02 : key.key === positive ? -0.02 : 0;
    save([clamp(x + (dx > 1 ? step("Left", "Right") : 0)), clamp(y + (dy > 1 ? step("Up", "Down") : 0))]);
  });
  return (
    <view
      class="w-full rounded-[16px] overflow-hidden bg-recess items-center justify-center"
      style={() => ({ maxWidth: Math.min(476, 244 * shape()), height: height() })}
      onLayout={(w) => resize(w)}
      onHover={(over) => (active = over)}
      accessibility={() => ({ role: "image", label: movable() ? label("position") : wallpaperName(path) })}
      onDrag={{
        start: () => {
          start = position(mode());
        },
        move: (dx, dy) => {
          if (!movable()) return;
          const [x, y] = overflow();
          set([x > 1 ? clamp(start[0] - dx / x) : start[0], y > 1 ? clamp(start[1] - dy / y) : start[1]]);
        },
        cancel: () => set(null),
        end: () => {
          const next = draft();
          if (next) save(next);
        },
      }}
    >
      {() => {
        const sample = source();
        if (!sample) return <Icon name="image" size={30} color={colors.muted} />;
        return (
          <image
            class="absolute"
            src={sample[0]}
            fit={fit() === "scaled" ? "contain" : "cover"}
            style={() => ({
              width: width() + overflow()[0],
              height: height() + overflow()[1],
              x: -overflow()[0] * shown()[0],
              y: -overflow()[1] * shown()[1],
            })}
          />
        );
      }}
      {() =>
        movable() && (
          <view class="absolute bottom-2 px-3 h-7 bg-black/60 rounded-full items-center gap-1.5">
            <Icon name="move" color="#ffffff" size={14} />
            <view class="text-xs text-white">{label("drag")}</view>
          </view>
        )
      }
    </view>
  );
}

function Tile({
  item,
  selected,
  choose,
  theme,
  height,
}: {
  item: Wallpaper;
  selected: Accessor<string>;
  choose: (path: string) => void;
  theme: (path: string) => void;
  height: Accessor<number>;
}) {
  const active = () => item.path === selected();
  const sample = preview(item.path);
  const [menu, show] = createSignal(false);
  const makeTheme = t("settings-themes-from-wallpaper");
  return (
    <view
      class="group grow w-0 rounded-[13px] border-[2px] p-0.5"
      style={() => ({
        height: height(),
        pressed: { opacity: 0.76 },
        borderColor: active() ? colors.accent : "#00000000",
      })}
      onMenu={computer().preview ? undefined : () => show(true)}
      onClick={() => choose(item.path)}
      accessibility={() => ({
        role: "button",
        label: item.live ? t("settings-appearance-wallpaper-video", { name: item.name }) : item.name,
        checked: active(),
      })}
    >
      <view class="w-full h-full rounded-[9px] bg-raised items-center justify-center">
        {() =>
          sample() ? (
            <image class="w-full h-full rounded-[9px] group-hover:opacity-90" src={sample()![0]} fit="cover" />
          ) : (
            <Icon name="image" color={colors.muted} />
          )
        }
        {item.live && (
          <view class="absolute bottom-2 right-2 rounded-full size-6 bg-black/60 items-center justify-center">
            <Icon name="play" color="#ffffff" size={12} />
          </view>
        )}
      </view>
      {() =>
        menu() && (
          <popup
            side="bottom"
            align="start"
            onClose={() => show(false)}
            class="flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
          >
            <view
              class="items-center h-9 hover:bg-hover px-3 rounded-[9px] text-sm"
              accessibility={{ role: "menuitem", label: makeTheme }}
              onClick={() => {
                show(false);
                theme(item.path);
              }}
            >
              {makeTheme}
            </view>
          </popup>
        )
      }
    </view>
  );
}

function grid(
  folders: WallpaperGroup[],
  selected: Accessor<string>,
  choose: (path: string) => void,
  theme: (path: string) => void,
) {
  const active = untrack(selected);
  const initial = folders.find((group) => group.wallpapers.some((pic) => pic.path === active)) ?? folders[0]!;
  const [group, pick] = createSignal(initial.path);
  const pictures = createMemo(() => folders.find((g) => g.path === group())!.wallpapers);
  const count = 8;
  const [page, turn] = createSignal(
    Math.max(0, Math.floor(initial.wallpapers.findIndex((pic) => pic.path === active) / count)),
  );
  const [width, resize] = createSignal(640);
  const height = () => Math.round(Math.max(68, width() / 4 / Math.max(shape(), 1.6)));
  return (
    <view class="flex-col gap-2" onLayout={(w) => resize(w)}>
      <view class="items-center justify-between flex-wrap gap-1">
        {folders.length > 1 ? (
          dropdown(
            t("settings-page-wallpaper"),
            folders.map((item) => ({ id: item.path, label: item.name })),
            group,
            (id) => {
              turn(0);
              pick(id);
            },
          )
        ) : (
          <view class="font-semibold text-[17px]">{initial.name}</view>
        )}
        {pagination(page, () => Math.ceil(pictures().length / count), turn)}
      </view>
      <view class="flex-col gap-1">
        {() => {
          const items = pictures().slice(page() * count, (page() + 1) * count);
          return Array.from({ length: Math.ceil(items.length / 4) }, (_, i) => (
            <view class="gap-1">
              {Array.from({ length: 4 }, (_, j) => {
                const item = items[i * 4 + j];
                return item ? (
                  <Tile item={item} selected={selected} choose={choose} theme={theme} height={height} />
                ) : (
                  <view class="grow w-0" />
                );
              })}
            </view>
          ));
        }}
      </view>
    </view>
  );
}

function shuffle(folders: WallpaperGroup[]) {
  const current = () => read<string>("luft.wallpaper-shuffle");
  const options = [{ id: "", label: label("shuffle-off") }, ...folders.map((g) => ({ id: g.path, label: g.name }))];
  const intervals = [5, 15, 60, 180, 1440].map((id) => ({
    id,
    label:
      id < 60
        ? t("settings-appearance-wallpaper-shuffle-minutes", { minutes: id })
        : t("settings-appearance-wallpaper-shuffle-hours", { hours: id / 60 }),
  }));
  return (
    <>
      {row(
        label("shuffle"),
        dropdown(label("shuffle"), options, current, (id) =>
          change(
            id ? { "luft.wallpaper-shuffle": id, "luft.wallpaper-shuffled": 0 } : { "luft.wallpaper-shuffle": "" },
          ),
        ),
      )}
      {() =>
        current() &&
        row(
          label("shuffle-every"),
          <view class="items-center gap-2">
            <IconButton
              icon="skip-forward"
              label={label("shuffle-next")}
              onClick={() => change({ "luft.wallpaper-shuffled": 0 })}
            />
            {dropdown(
              label("shuffle-every"),
              intervals,
              () => read<number>("luft.wallpaper-shuffle-every"),
              (id) => change({ "luft.wallpaper-shuffle-every": id }),
            )}
          </view>,
        )
      }
    </>
  );
}

const fits = [
  ["zoom", "fill"],
  ["scaled", "fit"],
  ["centered", "center"],
  ["stretched", "stretch"],
  ["wallpaper", "tile"],
  ["spanned", "span"],
] as const;
export function Gallery() {
  const [mode, select] = createSignal("both");
  const [busy, pending] = createSignal("");
  const [notice, tell] = createSignal("");
  const selected = createMemo(() => effective(mode()));
  const locked = createMemo(() => !!state()?.[0]);
  let latest = 0;
  const choose = (path: string) => {
    const request = ++latest;
    const side = mode();
    run<Focus>("position", path, (position) => {
      if (request === latest) post("settings.wallpaper", { mode: side, path, position, reposition: false });
    });
  };
  const perform = (op: string) => {
    pending(op);
    run<string | null>(
      op,
      undefined,
      (path) => {
        if (path) choose(path);
      },
      () => pending(""),
    );
  };
  const theme = (path: string) => {
    edit(t("settings-themes-from-wallpaper"), wallpaperName(path), (name) =>
      run("fromWallpaper", { path, name: name.trim() }, () => tell(t("settings-themes-added", { name }))),
    );
  };
  createEffect(() => {
    selected();
    tell("");
  });
  return (
    <view class="flex-col gap-3">
      <view class="items-center justify-center">
        {segments(
          t("settings-wallpaper-for"),
          mode,
          [
            ["both", "settings-wallpaper-both"],
            ["light", "settings-appearance-style-light"],
            ["dark", "settings-appearance-style-dark"],
          ],
          (value) => select(String(value)),
        )}
      </view>
      <view class="justify-center">
        {() => selected() && <Picture path={selected()} mode={mode} locked={locked()} />}
      </view>
      {() => {
        const collection = state();
        if (collection === undefined) return loading();
        if (!collection) return <view class="text-muted text-sm">{t("settings-change-failed")}</view>;
        const [managed, library] = collection;
        const folders: WallpaperGroup[] = [
          ...(library.wallpapers.length
            ? [{ name: label("yours"), path: library.folder, wallpapers: library.wallpapers }]
            : []),
          ...library.groups,
          ...library.system,
        ];
        return (
          <>
            {!managed &&
              (folders.length ? (
                grid(folders, selected, choose, theme)
              ) : (
                <view class="text-sm text-muted">{label("empty")}</view>
              ))}
            {!managed && !computer().preview && (
              <view class="items-center gap-2 flex-wrap">
                <Button
                  label={t("settings-wallpaper-choose")}
                  disabled={() => !!busy()}
                  busy={() => busy() === "choose"}
                  onClick={() => perform("choose")}
                />
                <Button
                  label={label("add")}
                  disabled={() => !!busy()}
                  busy={() => busy() === "add"}
                  onClick={() => perform("add")}
                />
                <IconButton icon="folder-open" label={label("folder")} onClick={() => run("folder")} />
              </view>
            )}
            <Group>
              {row(
                label("fit-title"),
                dropdown(
                  label("fit-title"),
                  fits.map(([id, key]) => ({ id, label: label(key) })),
                  fit,
                  (id) => change({ "background.picture-options": id }),
                ),
              )}
              {!managed && !!folders.length && shuffle(folders)}
              {() =>
                hardware()?.battery && toggle("luft.live-wallpaper-on-battery", "settings-appearance-wallpaper-battery")
              }
              {() =>
                !computer().preview &&
                selected() &&
                navigation(t("settings-themes-from-wallpaper"), "palette", () => theme(selected()))
              }
            </Group>
            {() => notice() && <view class="text-sm text-muted">{notice()}</view>}
          </>
        );
      }}
    </view>
  );
}
