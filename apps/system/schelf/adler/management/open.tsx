import { createEffect, createSignal, quit, requestClose, untrack } from "@lantharos/adler";
import { launch, post } from "@lantharos/adler/shell";
import { Button, t } from "@lantharos/kontur";
import { preview, type Installed } from "../store/data.ts";
import { opened } from "./activity.tsx";

interface OpenProps {
  record: Installed;
  /** What the app is started by when it isn’t in the menu. */
  id: string;
  primary: boolean;
}

/** Opens an app from the installer, which closes once the app is there to stay. */
export function Open({ record, id, primary }: OpenProps) {
  const [busy, wait] = createSignal(false);
  createEffect(() => {
    const reply = opened();
    if (!reply || !untrack(busy)) return;
    wait(false);
    if (!reply.error && !reply.data) quit();
  });
  const start = () => {
    if (record.desktop && !preview()) {
      wait(true);
      post("activate:schelf.launch", { key: record.key });
    } else {
      launch(id);
      requestClose();
    }
  };
  return <Button primary={primary} label={t("app-open")} busy={busy} onClick={start} />;
}
