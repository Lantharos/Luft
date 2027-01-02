import { refresh } from "../commands.ts";
import type { Browser } from "../model.ts";

interface Told {
  /** What to say while it’s happening. */
  doing?: string;
  /** What to say once it has happened. */
  done?: string;
}

/** Waits for something in the cloud, telling how it goes at the bottom of the window. */
export async function cloudAction<T>(app: Browser, work: Promise<T>, { doing, done }: Told = {}) {
  if (doing) app.setBusy(doing);
  try {
    const result = await work;
    app.tell(done ? { title: done } : null);
    void refresh();
    return result;
  } finally {
    app.setBusy(null);
  }
}
