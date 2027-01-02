import { createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { bytes, t } from "@lantharos/kontur";
import { followOperation, operations, run, stopOperation, type Operation, type Progress } from "../commands.ts";

/** What’s being done, by everything it’s done to. */
const byKey = createMemo(() => {
  const index = new Map<string, Operation>();
  for (const op of operations()) {
    for (const key of [op.key, ...op.members]) {
      if (index.get(key)?.state !== "running") index.set(key, op);
    }
  }
  return index;
});

export function activityFor(keys: string[]) {
  return createMemo(() => {
    const index = byKey();
    for (const key of keys) {
      const op = index.get(key);
      if (op) return op;
    }
  });
}

export const beingWorkedOn = (keys: string[]) => keys.some((key) => byKey().has(key));

const [latest, begin] = createSignal<number | undefined>(undefined);
/** What this window asked for last. */
export const latestWork = createMemo(() => operations().find(({ id }) => id === latest()));

/** Does what a page offers as a plan. */
export async function start(plan: string, title: string) {
  begin(await run(plan, title));
}

const followed = new Map<number, Accessor<Progress | undefined>>();

/** How far work has come. It’s followed from the first time that’s asked until it’s done. */
function progressOf(id: number) {
  const before = followed.get(id);
  if (before) return before();
  const [progress, report] = createSignal<Progress | undefined>(undefined);
  followed.set(id, progress);
  void followOperation(id, report);
  return progress();
}

/** Forgets how far work came once it’s done. */
export function forgetFinished() {
  createEffect(() => {
    const going = new Set(operations().map(({ id }) => id));
    for (const id of followed.keys()) if (!going.has(id)) followed.delete(id);
  });
}

const [inline, updateInline] = createSignal(new Map<number, number>());

/** The work no page shows itself. */
export const unseen = createMemo(() => operations().filter(({ id }) => !inline().has(id)));

/** Says that a page shows this work, so the sidebar doesn’t have to. */
export function observe(id: number) {
  const [visible, setVisible] = createSignal(false);
  const change = (shown: boolean) => {
    if (shown === untrack(visible)) return;
    setVisible(shown);
    updateInline((counts) => {
      const next = new Map(counts);
      const count = (counts.get(id) ?? 0) + (shown ? 1 : -1);
      if (count) next.set(id, count);
      else next.delete(id);
      return next;
    });
  };
  change(true);
  onCleanup(() => change(false));
  return { visible, change };
}

const DOING = { install: "installing", remove: "removing", update: "updating" } as const;

function stageOf({ state, action }: Operation, progress?: Progress) {
  const step = progress?.stage;
  if (state === "queued" || step === "waiting") return `operation-waiting-${action}` as const;
  if (step === "downloading" || step === "preparing") return `operation-${step}` as const;
  return `operation-${DOING[action]}` as const;
}

/** What’s being done about one app, for a page that shows it itself instead of leaving it to the sidebar. */
export function createActivity(current: Accessor<Operation | undefined>) {
  const id = createMemo(() => current()?.id);
  const progress = createMemo(() => {
    const op = current();
    return op?.state === "running" ? progressOf(op.id) : undefined;
  });
  return {
    op: current,
    id,
    failed: createMemo(() => current()?.state === "failed"),
    stage: createMemo(() => {
      const op = current();
      return op && stageOf(op, progress());
    }),
    fraction: createMemo(() => progress()?.fraction),
    /** How much of a download is here, such as 12 of 84 MB. */
    transferred: createMemo(() => {
      const transfer = progress()?.transfer;
      return transfer?.total
        ? t("operation-transferred", { done: bytes(transfer.done), total: bytes(transfer.total) })
        : "";
    }),
    cancel: () => void stopOperation(id()!),
  };
}

/** Which of several pieces of work is going on, such as 2 of 5. */
export function queuePosition(current: Accessor<number | undefined>) {
  const positions = new Map<number, number>();
  const total = createMemo(() => {
    const jobs = operations().filter(({ state }) => state !== "failed");
    if (!jobs.some(({ id }) => positions.has(id))) positions.clear();
    for (const { id } of jobs) if (!positions.has(id)) positions.set(id, positions.size + 1);
    return positions.size;
  });
  return createMemo(() => {
    const id = current();
    if (id === undefined || total() < 2) return "";
    const index = positions.get(id);
    return index ? t("operation-position", { index, total: total() }) : "";
  });
}
