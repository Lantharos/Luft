import { createMemo } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { locked } from "../permissions/policy.tsx";
import type { Access } from "../store/access.ts";
import { checking, enqueue, found } from "../store/actions.ts";
import type { Installed } from "../store/data.ts";
import { confirm } from "../store/review.tsx";

export interface UpdateResult {
  apps: Update[];
  failed: string[];
  ahead: string[];
  sabine: { version: string; apps: string[] } | null;
  stranded: string[];
}

interface Update {
  id: string;
  icon?: string;
  desktop?: string;
  key: string;
  source: string;
  name: string;
  from?: string;
  to?: string;
  size: number;
  installation?: string;
  platform: boolean;
  store?: Access & {
    consent: Access & { permissions?: { unsandboxed?: string } };
    replacement?: string;
    widens: boolean;
    movesInside: boolean;
    movesOut: boolean;
  };
}

function needsReview({ store }: Update) {
  return !!(store?.widens || store?.replacement || store?.movesInside);
}

function actionFor(entry: Update, group: Update[], revision: number) {
  const { key, store, source } = entry;
  return {
    kind: "update" as const,
    revision,
    key: "update/" + key,
    name: group.length ? t(source === "system" ? "updates-system" : "store-debian") : entry.name,
    message: store?.movesInside
      ? t("updates-moves-inside")
      : store?.movesOut
        ? t("updates-moves-out")
        : store?.widens
          ? t("updates-widens")
          : undefined,
    size: group.length ? group.reduce((sum, item) => sum + item.size, 0) : entry.size,
    access: store?.access,
    inShell: store?.inShell,
    extension: store?.consent.extension,
    fullAccess: store?.consent.fullAccess,
    reason: store?.consent.permissions?.unsandboxed,
    replacement: store?.replacement,
  };
}

function updateGroups(items: Update[], revision: number) {
  const groups = new Map(
    ["system", "debian"].map((source) => [source, items.filter((entry) => source === entry.source)]),
  );
  return items.flatMap((entry) => {
    const group = groups.get(entry.source) ?? [];
    if (group.length && group[0] !== entry) return [];
    const keys = group.length ? group.map((item) => item.key) : [entry.key];
    const review = needsReview(entry);
    const label = t(group.length ? "store-update-group" : review ? "updates-review" : "updates-update");
    const action = actionFor(entry, group, revision);
    const run = () => (review ? confirm(action) : enqueue(action));
    return [{ entry, group, keys, label, action, run, review }];
  });
}

export const updates = createMemo(() => {
  const current = found();
  return current?.data ? updateGroups(current.data.apps, current.revision) : [];
});
export type UpdateGroup = ReturnType<typeof updates>[number];

const byKey = createMemo(() => {
  const index = new Map<string, UpdateGroup>();
  for (const row of updates()) for (const key of row.keys) index.set(key, row);
  return index;
});

export const updateFor = (record: Installed) => byKey().get(record.key);

export const versions = ({ from, to }: Update) => [from !== to && from, to].filter(Boolean).join(" → ");

/** Starts these updates, the Flatpak apps of one installation as one job. */
export function updateAll(rows: UpdateGroup[]) {
  for (const batch of Map.groupBy(rows, ({ entry }) => entry.installation ?? entry.key).values()) {
    const action = batch[0]!.action;
    if (batch.length === 1) enqueue(action);
    else
      enqueue(
        { ...action, name: t("updates-batch", { count: batch.length }) },
        batch.map((row) => row.action.key),
      );
  }
}

export function shortcut(record: Installed) {
  const row = updateFor(record);
  if (!row || checking() || locked(row.action.key)) return;
  return { label: row.label, onClick: row.run };
}
