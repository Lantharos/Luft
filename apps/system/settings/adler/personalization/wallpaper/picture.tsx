import { createMemo, createSignal, onKey, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { colors, dialogOpen, Icon, t, textFocused } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { read } from "../../shared/controls";
import type { DisplayState } from "../../devices/displays/model";
import type { Focus } from "./types";
import { wallpaperName } from "./current";

const displays = feed<DisplayState | null>("settings.display");
const fit = () => read<string>("background.picture-options");
const position = (mode: string) => read<Focus>("luft.wallpaper-focus" + suffix(mode));

/** Which of the two wallpapers a mode is about: the light one, or the dark one. */
export function suffix(mode: string) {
  if (mode === "both") return read("interface.color-scheme") === "prefer-dark" ? "-dark" : "";
  return mode === "dark" ? "-dark" : "";
}

export function displayShape() {
  const head = displays()?.[2].find((head) => head[2]);
  const mode = head?.[5].find((m) => m[5]);
  if (!head || !mode) return 16 / 10;
  return head[4][3] % 2 ? mode[2] / mode[1] : mode[1] / mode[2];
}

type Sample = [string, number, number];
export function thumbnail(path: string) {
  const [source, show] = createSignal<Sample | null>(null);
  run<Sample>("preview", path, show, undefined, () => show(null));
  return source;
}

/** The wallpaper on the display it will fill, which can be dragged to show another part. */
export function Picture({ path, mode, locked }: { path: string; mode: Accessor<string>; locked: boolean }) {
  const source = thumbnail(path);
  const [width, resize] = createSignal(432);
  const [draft, set] = createSignal<Focus | null>(null);
  const height = () => Math.round(width() / displayShape());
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
      class="w-full rounded-group overflow-hidden bg-recess items-center justify-center"
      style={() => ({ maxWidth: Math.min(476, 244 * displayShape()), height: height() })}
      onLayout={(w) => resize(w)}
      onHover={(over) => (active = over)}
      accessibility={() => ({ role: "image", label: movable() ? t("settings-appearance-wallpaper-position") : wallpaperName(path) })}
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
            <view class="text-caption text-white">{t("settings-appearance-wallpaper-drag")}</view>
          </view>
        )
      }
    </view>
  );
}
