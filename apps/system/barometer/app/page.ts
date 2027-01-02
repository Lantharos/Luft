import { createSignal, keep, restored } from "@lantharos/adler";

/** The page with what runs. The others are parts of the computer. */
export const TASKS = "apps";

export const [page, open] = createSignal(restored<string>() ?? TASKS);
keep(page);
