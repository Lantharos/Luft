import { notifyError } from "@lantharos/kontur";

/** Does things one after another, in the order they were typed. */
export function createQueue() {
  let last = Promise.resolve();
  let waiting = 0;
  return {
    busy: () => waiting > 0,
    add(task: () => Promise<void> | void) {
      waiting++;
      last = last
        .then(task)
        .catch(notifyError)
        .finally(() => waiting--);
    },
  };
}
