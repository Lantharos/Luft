import { createSignal } from "@lantharos/adler";
import type { ToastMessage } from "@luft/kontur";

export const [notice, notify] = createSignal<ToastMessage | null>(null);

export const complain = (error: unknown) => notify({ title: (error as Error).message, icon: "triangle-alert" });
