import { showMessage, t } from "@lantharos/kontur";

/** Says in a dialog why something didn’t work. */
export const report = (title: string) => (error: Error) => void showMessage(t(title), error.message);
