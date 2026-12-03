import type Clutter from 'gi://Clutter';

import type { Pace } from './pace.js';

/** Something a widget follows: it calls `changed` when there's news and returns how to stop. */
export type Source = (changed: () => void, pace: Pace) => () => void;

/**
 * Runs `update` once, then again whenever a source has news, following the sources only while the pace is active.
 * Becoming active again catches up at once. Returns the first update's result, settled, for updates that load.
 */
export function follow(actor: Clutter.Actor, pace: Pace, sources: readonly Source[], update: () => unknown): Promise<void> {
  let stops: (() => void)[] = [];
  let following = false;
  let first: unknown = null;
  let updated = false;
  const run = () => {
    const result = update();
    if (updated) return;
    updated = true;
    first = result;
  };
  const stop = () => {
    for (const stopping of stops) stopping();
    stops = [];
  };
  const sync = () => {
    stop();
    following = pace.active;
    if (!following) return;
    stops = sources.map(source => source(run, pace));
    run();
  };
  const unwatch = pace.watch(sync);
  actor.connect('destroy', () => {
    unwatch();
    stop();
  });
  sync();
  if (!following) run();
  return Promise.resolve(first).then(() => {}, () => {});
}
