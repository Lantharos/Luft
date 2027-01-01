import { createMemo, createSignal } from "@lantharos/adler";
import { guessGeometry, type Geometry } from "../board/geometry.ts";
import { ALTGR, SHIFT, usesAltGr } from "../board/levels.ts";
import { keepShape, shapeOf, VIEWED } from "../layout/shape.ts";
import { mainSource } from "../state/library.ts";
import { NOTHING, type Layout } from "../types.ts";

const SHIFTS = ["LFSH", "RTSH"];
export const isShift = (key: string) => SHIFTS.includes(key);
export const isAltGr = (key: string) => key === "RALT";

function toggled(names: ReadonlySet<string>, name: string, on: boolean) {
  const next = new Set(names);
  if (on) next.add(name);
  else next.delete(name);
  return next;
}

/** A layout that’s only looked at, which follows what’s typed. */
export function createViewer(opened: Layout & { custom: boolean }) {
  const [selected, select] = createSignal("AC01");
  const [shape, setShape] = createSignal<Geometry>(shapeOf(VIEWED) ?? guessGeometry(mainSource()));
  const [held, hold] = createSignal<ReadonlySet<string>>(new Set());
  const [latched, latch] = createSignal<ReadonlySet<string>>(new Set());
  const pressed = createMemo(() => new Set([...held(), ...latched()]));
  const altGr = usesAltGr(opened.keys);
  return {
    layout: opened,
    custom: opened.custom,
    altGr,
    levels: (name: string) => opened.keys[name] ?? NOTHING,
    selected,
    select,
    shape,
    setShape(next: Geometry) {
      setShape(next);
      keepShape(VIEWED, next);
    },
    pressed,
    level: createMemo(
      () => (SHIFTS.some((key) => pressed().has(key)) ? SHIFT : 0) + (altGr && pressed().has("RALT") ? ALTGR : 0),
    ),
    press: (name: string, down: boolean) => hold(toggled(held(), name, down)),
    latch: (name: string) => latch(toggled(latched(), name, !latched().has(name))),
    release: () => hold(new Set<string>()),
  };
}

export type Viewer = ReturnType<typeof createViewer>;
