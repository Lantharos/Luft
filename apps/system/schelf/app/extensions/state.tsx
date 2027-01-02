import { onCleanup } from "@lantharos/adler";
import { ConfirmDialog, openDialog } from "@lantharos/kontur";
import { watchExtensions } from "../commands.ts";

let followers = 0;
/** Keeps the list of extensions up to date while what asks for it is open. */
export function followExtensions() {
  if (!followers++) void watchExtensions(true);
  onCleanup(() => {
    if (!--followers) void watchExtensions(false);
  });
}

interface Question {
  title: string;
  detail: string;
  action: string;
  work: () => Promise<void>;
}

/** Asks before something that can’t be undone. */
export const confirm = ({ title, detail, action, work }: Question) =>
  openDialog((close) => (
    <ConfirmDialog title={title} detail={detail} confirm={action} onConfirm={work} onClose={close} />
  ));
