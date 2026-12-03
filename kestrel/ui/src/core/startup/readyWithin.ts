import GLib from 'gi://GLib';

/** Settles when `ready` does, or after `limit` milliseconds if that comes first, leaving no timer behind. */
export function readyWithin(ready: Promise<unknown>, limit: number): Promise<void> {
  return new Promise(resolve => {
    let timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, limit, () => {
      timer = 0;
      resolve();
      return GLib.SOURCE_REMOVE;
    });
    void ready.finally(() => {
      if (timer) GLib.source_remove(timer);
      timer = 0;
      resolve();
    });
  });
}
