import { createEffect, onCleanup, type Accessor } from "@lantharos/adler";
import { forgetKey, securityKey, watchForKey } from "../commands.ts";

/** The security key plugged in now, looked for only while `wanted`. */
export function pluggedKey(wanted: Accessor<boolean>) {
  createEffect(() => {
    if (!wanted()) return;
    void watchForKey();
    onCleanup(() => void forgetKey());
  });
  return securityKey;
}
