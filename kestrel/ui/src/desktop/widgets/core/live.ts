import type Clutter from 'gi://Clutter';

import type { Pace } from './pace.js';

/** Something a widget follows: it calls `changed` when there's news and returns how to stop. */
export type Source = (changed: () => void, pace: Pace) => () => void;

/**
 * Runs `update` once, then again whenever a source has news, following the sources only while the pace is active.
 * Becoming active again catches up at once.
 */
export function follow(actor: Clutter.Actor, pace: Pace, sources: readonly Source[], update: () => void): void {
  let stops: (() => void)[] = [];
  let following = false;
  const stop = () => {
    for (const stopping of stops) stopping();
    stops = [];
  };
  const sync = () => {
    stop();
    following = pace.active;
    if (!following) return;
    stops = sources.map(source => source(update, pace));
    update();
  };
  const unwatch = pace.watch(sync);
  actor.connect('destroy', () => {
    unwatch();
    stop();
  });
  sync();
  if (!following) update();
}
