import { createSignal, type Child } from "@lantharos/adler";
import type { ToastMessage } from "../index.ts";

export const [dialog, setDialog] = createSignal<(() => Child) | null>(null);
export const [toast, announce] = createSignal<ToastMessage | null>(null);

export const show = (content: () => Child) => setDialog(() => content);
export const close = () => setDialog(null);
