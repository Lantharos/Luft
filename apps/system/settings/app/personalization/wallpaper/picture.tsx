import { createMemo, createSignal, onKey, type Accessor, createResource } from "@lantharos/adler";
import { colors, dialogOpen, Icon, t, textFocused } from "@lantharos/kontur";
import { displays, moveWallpaper, wallpaperThumbnail, type WallpaperSide } from "../../commands";
import { read } from "../../shared/settings";
import { wallpaperName } from "./current";

/** A point of a picture, as parts of its width and height. */
type Focus = [x: number, y: number];

const fit = () => read("background.picture-options");
const position = (side: WallpaperSide) => read(`luft.wallpaper-focus${suffix(side)}`);

/** Which of the two wallpapers a mode is about: the light one, or the dark one. */
export function suffix(side: WallpaperSide) {
  if (side === "both") return read("interface.color-scheme") === "prefer-dark" ? "-dark" : "";
  return side === "dark" ? "-dark" : "";
}

export function displayShape() {
  const display = displays()?.displays.find(({ enabled }) => enabled);
  const mode = display?.modes.find(({ current }) => current);
  if (!display || !mode) return 16 / 10;
  return display.transform % 2 ? mode.height / mode.width : mode.width / mode.height;
}

/** A smaller copy of a wallpaper, unless none can be made. */
export const thumbnail = (path: string) => {
  const small = createResource(() => path, wallpaperThumbnail);
  void small.error;
  return small;
};

/** The wallpaper on the display it will fill, which can be dragged to show another part. */
export function Picture({ path, side, locked }: { path: string; side: Accessor<WallpaperSide>; locked: boolean }) {
  const source = thumbnail(path);
  const [width, resize] = createSignal(432);
  const [draft, set] = createSignal<Focus | null>(null);
  const height = () => Math.round(width() / displayShape());
  const overflow = createMemo<Focus>(() => {
    const sample = source();
    if (!sample || fit() !== "zoom") return [0, 0];
    const aspect = sample.width / sample.height;
    return [Math.max(0, height() * aspect - width()), Math.max(0, width() / aspect - height())];
  });
  const movable = () => !locked && overflow().some((v) => v > 1);
  const shown = () => draft() ?? position(side());
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const save = (next: Focus) => {
    const [x, y] = position(side());
    if (next[0] !== x || next[1] !== y) void moveWallpaper(path, side(), ...next);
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
      class="w-full rounded-group overflow-hidden bg-recess items-center justify-center"
      style={() => ({ maxWidth: Math.min(476, 244 * displayShape()), height: height() })}
      onLayout={(w) => resize(w)}
      onHover={(over) => (active = over)}
      accessibility={() => ({
        role: "image",
        label: movable() ? t("settings-appearance-wallpaper-position") : wallpaperName(path),
      })}
      onDrag={{
        start: () => {
          start = position(side());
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
            src={sample.path}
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
            <view class="text-caption text-white">{t("settings-appearance-wallpaper-drag")}</view>
          </view>
        )
      }
    </view>
  );
}
