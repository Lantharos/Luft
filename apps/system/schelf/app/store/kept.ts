import { createResource, createSignal, untrack } from "@lantharos/adler";

/** Loads something once it’s asked for, and keeps showing what was there while it loads again. */
export function createKept<T>(load: () => Promise<T>) {
  const [wanted, want] = createSignal(false);
  const value = createResource(wanted, load);
  const { loading, error } = value;
  return { value, loading, error, look: () => (untrack(wanted) ? value.reload() : void want(true)) };
}
