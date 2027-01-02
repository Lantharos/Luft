import { createMemo, createSignal, createTask, untrack } from "@lantharos/adler";
import { checkUpdates, onFinished, preview, startUpdates, type Found } from "../commands.ts";
import { locked } from "../permissions/policy.tsx";

const [found, publish] = createSignal<Found | undefined>(undefined);
/** The updates of the last look, unless it failed. */
export { found };

/** Whether something was done since the look that’s under way began. */
let outdated = false;
const looking = createTask(async () => {
  let latest: Found;
  do {
    outdated = false;
    latest = await checkUpdates();
  } while (outdated);
  return latest;
});
export const checking = looking.busy;
/** Why the last look failed. */
export const unchecked = looking.error;
/** How many updates there are. */
export const waiting = createMemo(() => found()?.apps.length ?? 0);

export async function check() {
  if (!untrack(checking)) publish(await looking.run());
}

export function checkOnce() {
  if (!untrack(preview) && !untrack(found) && !untrack(unchecked)) void check();
}

/** Starts an update, or several as one job, as long as it’s from the last look. */
export function enqueue({ key, name, revision }: { key: string; name: string; revision: number }, keys = [key]) {
  if (!preview() && !checking() && !locked(key) && revision === found()?.revision)
    void startUpdates(revision, keys, name);
}

/** Keeps what was found right as things are updated, installed and removed. */
export function followChanges() {
  onFinished((finished) => {
    if (checking()) outdated = true;
    else if (finished.kind !== "updated" && (found() || unchecked())) return void check();
    if (finished.kind !== "updated") return;
    const done = new Set(finished.keys);
    publish((current) => current && { ...current, apps: current.apps.filter(({ key }) => !done.has(key)) });
  });
}
