import { after, createEffect, createSignal, motion, onCleanup, type Accessor, type Style } from "@lantharos/adler";

export type Transition = "back" | "forward" | "section";

export function enter(x = 0, y = 0, scale = 1, duration = 240): Style {
  const mode = motion();
  if (mode === "off") return {};
  return {
    starting: mode === "full" ? { x, y, scale, opacity: 0 } : { opacity: 0 },
    settle: "smooth",
    settleDuration: mode === "full" ? duration : 120,
  };
}

export function pageEntrance(direction?: Transition): Style {
  if (!direction) return {};
  return direction === "section" ? enter(0, 16, 1, 265) : enter(direction === "back" ? -38 : 38, 0, 1, 285);
}

export function press(scale = 0.86) {
  return motion() === "full" ? { scale } : { opacity: 0.8 };
}

export function squeeze() {
  return { opacity: 0.8, squeeze: motion() === "full" };
}

export function presence<T>(current: Accessor<T | null>, duration: number) {
  const [shown, show] = createSignal<T | null>(null);
  const [leaving, leave] = createSignal(false);
  createEffect(() => {
    const next = current();
    if (next !== null || motion() === "off") {
      leave(false);
      show(() => next);
    } else if (shown() !== null) {
      leave(true);
      onCleanup(after(duration, () => show(null)));
    }
  });
  return { shown, leaving };
}
