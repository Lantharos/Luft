import { createSignal } from "@lantharos/adler";

/** The address of the link in a text the pointer is on. */
export const [pointedLink, pointAtLink] = createSignal<string | undefined>(undefined);
