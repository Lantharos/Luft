import { createSignal } from "@lantharos/adler";
import { Dialog, NavTile, openDialog, SliderTile, t } from "@luft/kontur";
import { path, task, uri } from "../connections/state.tsx";
import type { Browser } from "../model.ts";
import { Problem } from "./sealed.tsx";
import { showOwnKey } from "./share.tsx";

const NEVER = 0;
const waits = [5, 15, 30, 60, NEVER];

/** Locks an open folder, and leaves it if it’s being looked at. */
export function lockFolder(app: Browser, folder: string) {
  const locked = () => {
    const current = path({ uri: app.location() ?? "" });
    if (current === folder || current.startsWith(folder + "/"))
      app.visit(uri(folder.slice(0, folder.lastIndexOf("/")) || "/"));
    else app.reload();
  };
  task("vault").run({ action: "lock", path: folder }, locked, (error) => app.ask({ type: "error", message: error }));
}

export const encryptionOptions = () =>
  openDialog((close) => {
    const job = task("vault");
    const [idle, set] = createSignal(NEVER);
    job.run<number>({ action: "idle" }, set);
    return (
      <Dialog title={t("rover-vault-actions")} onClose={close}>
        <SliderTile
          label={t("rover-vault-idle")}
          current={() => Math.max(0, waits.indexOf(idle()))}
          apply={(step) => {
            set(waits[step]!);
            job.run<number>({ action: "idle", minutes: waits[step] }, set);
          }}
          max={waits.length - 1}
          step={1}
          format={(step) =>
            waits[step] === NEVER ? t("rover-vault-idle-never") : t("rover-vault-idle-after", { minutes: waits[step]! })
          }
        />
        <NavTile icon="key-round" label={t("rover-my-key-title")} onClick={showOwnKey} />
        <Problem text={job.error} />
      </Dialog>
    );
  });
