import { createEffect, createSignal, feed, post } from "@lantharos/adler";

/** The page with what runs. The others are parts of the computer. */
export const TASKS = "apps";

export const [page, open] = createSignal(feed<string>("window.restored")() ?? TASKS);

createEffect(() => post("window.keep", page()));
