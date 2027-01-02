import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import type { Span } from "../commands.ts";
import { drive, editing, openSegment } from "../state/drives.ts";
import { describePlan } from "./describe.ts";
import { apply, layoutOf, type Layout, type Step } from "./model.ts";

interface Draft extends Span {
  key: string;
}

export const [steps, setSteps] = createSignal<Step[]>([]);
const [history, setHistory] = createSignal<Step[][]>([]);
export const select = openSegment;
/** Where a partition is being dragged to. */
export const [draft, setDraft] = createSignal<Draft | null>(null);

/** The plan while it’s carried out, when the drive is between the one and the other. */
const [frozen, setFrozen] = createSignal<Layout | null>(null);

export const base = createMemo(() => (drive() ? layoutOf(drive()!) : null));
const planned = createMemo(() => base() && steps().reduce(apply, base()!));
export const layout = createMemo(() => {
  if (frozen()) return frozen();
  const moved = draft();
  return planned() && moved ? apply(planned()!, { kind: "place", ...moved }) : planned();
});
export const described = createMemo(() => (base() ? describePlan(base()!, steps()) : []));

/** The encrypted partitions that are given another size with what’s on them. */
export const resealed = createMemo(() =>
  (base()?.parts ?? []).filter(({ key, size, encrypted }) => {
    const own = steps().filter((step) => step.key === key);
    const kept = own.slice(0, own.findIndex(({ kind }) => kind === "format") + 1 || undefined);
    return encrypted && kept.some((step) => step.kind === "place" && step.size !== size);
  }),
);

/** Keeps the map on the plan, and returns what lets it follow the drive again. */
export function freeze() {
  setFrozen(untrack(planned));
  return () => setFrozen(null);
}

let created = 0;
export const newKey = () => `new:${++created}`;

function merge(last: Step, next: Step): Step | null {
  if (last.key !== next.key) return null;
  if (next.kind === "delete") return next;
  if (last.kind === "create" && next.kind !== "create") {
    const { kind, ...fields } = next;
    return { ...last, ...fields };
  }
  if (last.kind === "place" && next.kind === "place") return next;
  if (last.kind === "format" && next.kind === "format") return next;
  if (last.kind === "change" && next.kind === "change") return { ...last, ...next };
  return null;
}

function changesNothing(layout: Layout, step: Step) {
  const part = layout.parts.find(({ key }) => key === step.key);
  if (!part) return false;
  if (step.kind === "place") return step.offset === part.offset && step.size === part.size;
  if (step.kind !== "change") return false;
  const flags = step.flags ?? part.flags;
  return (
    (step.type ?? part.type) === part.type &&
    (step.name ?? part.name) === part.name &&
    (step.label ?? part.label) === part.label &&
    flags.length === part.flags.length &&
    flags.every((bit) => part.flags.includes(bit))
  );
}

function after(before: Step[], step: Step) {
  if (step.kind === "delete" && step.key.startsWith("new:")) return before.filter(({ key }) => key !== step.key);
  const last = before.at(-1);
  const merged = last && merge(last, step);
  const earlier = merged ? before.slice(0, -1) : before;
  const next = merged ?? step;
  return changesNothing(earlier.reduce(apply, base()!), next) ? earlier : [...earlier, next];
}

export const push = (step: Step) =>
  untrack(() =>
    batch(() => {
      const before = steps();
      setHistory((past) => [...past, before]);
      setSteps(after(before, step));
    }),
  );

export function undo() {
  const previous = untrack(history).at(-1);
  if (!previous) return;
  batch(() => {
    setSteps(previous);
    setHistory((past) => past.slice(0, -1));
  });
}

export function forget() {
  batch(() => {
    setSteps([]);
    setHistory([]);
    setDraft(null);
  });
}

createEffect(() => {
  if (!editing()) untrack(forget);
});
