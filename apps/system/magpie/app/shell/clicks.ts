import { DOUBLE_CLICK } from "@lantharos/kontur";

/** What a click does, with something more for the second of two quick ones. */
export function twice(run: () => void, each?: () => void) {
  let last = 0;
  return () => {
    const again = Date.now() - last <= DOUBLE_CLICK;
    last = again ? 0 : Date.now();
    each?.();
    if (again) run();
  };
}
