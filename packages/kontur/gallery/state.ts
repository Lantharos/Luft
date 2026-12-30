import { createSignal } from "@lantharos/adler";
import type { ToastMessage } from "../index.ts";

export const [toast, announce] = createSignal<ToastMessage | null>(null);
