import { createTask, quit, requestClose } from "@lantharos/adler";
import { launch } from "@lantharos/adler/shell";
import { Button, t } from "@lantharos/kontur";
import { preview, type Entry } from "../commands.ts";
import { openInstalled } from "../management/opening.tsx";

interface OpenProps {
  record: Entry;
  /** What the app is started by when it isn’t in the menu. */
  id: string;
  primary: boolean;
}

/** Opens an app from the installer, which closes once the app is there to stay. */
export function Open({ record, id, primary }: OpenProps) {
  const opening = createTask(async () => {
    if (await openInstalled(record)) quit();
  });
  const start = () => {
    if (record.desktop && !preview()) return void opening.run();
    launch(id);
    requestClose();
  };
  return <Button primary={primary} label={t("app-open")} busy={opening.busy} onClick={start} />;
}
