import { batch, createEffect, createSignal, untrack } from "@lantharos/adler";
import * as system from "../commands.ts";
import type { Joining } from "../commands.ts";
import { stick } from "../commands.ts";
import { reached, skip } from "./flow.ts";

const [joining, join] = createSignal<Joining | null>(null);
/** Why an organization’s file on a stick can’t be used. */
const [unusable, refuse] = createSignal("");
export { joining, unusable };

export async function joinWithCode(code: string) {
  const found = await system.joinWithCode(code);
  batch(() => {
    join(found);
    refuse("");
    skip("organization", false);
  });
}

/** Takes up an organization’s file as soon as a stick with one is in. */
export function follow() {
  createEffect(() => {
    const found = stick();
    if (!found || untrack(() => reached("organization"))) return;
    batch(() => {
      join(found.kind === "valid" ? found : null);
      refuse(found.kind === "invalid" ? found.problem : "");
      skip("organization", false);
    });
  });
}
