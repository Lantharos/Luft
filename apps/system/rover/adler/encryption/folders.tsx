import { createResource, createSignal, createTask } from "@lantharos/adler";
import { Dialog, NavTile, openDialog, Problem, SliderTile, t } from "@lantharos/kontur";
import { lock, lockAfter, refresh, setLockAfter } from "../commands.ts";
import { path, uri } from "../folder/entries.ts";
import type { Browser } from "../model.ts";
import { showOwnKey } from "./share.tsx";

const NEVER = 0;
const waits = [5, 15, 30, 60, NEVER];

/** Locks an open folder, and leaves it if it’s being looked at. */
export async function lockFolder(app: Browser, folder: string) {
  await lock(folder);
  const current = path({ uri: app.location() ?? "" });
  if (current === folder || current.startsWith(folder + "/"))
    app.visit(uri(folder.slice(0, folder.lastIndexOf("/")) || "/"));
  else void refresh();
}

export const encryptionOptions = () =>
  openDialog((close) => {
    const kept = createResource(() => true, lockAfter);
    const [chosen, choose] = createSignal<number | undefined>(undefined);
    const idle = () => chosen() ?? kept() ?? NEVER;
    const job = createTask(async (minutes: number) => {
      const before = idle();
      choose(minutes);
      try {
        await setLockAfter(minutes);
      } catch (error) {
        choose(before);
        throw error;
      }
    });
    return (
      <Dialog title={t("rover-vault-actions")} onClose={close}>
        <SliderTile
          label={t("rover-vault-idle")}
          value={() => Math.max(0, waits.indexOf(idle()))}
          onChange={(step) => void job.run(waits[step]!)}
          max={waits.length - 1}
          step={1}
          format={(step) =>
            waits[step] === NEVER ? t("rover-vault-idle-never") : t("rover-vault-idle-after", { minutes: waits[step]! })
          }
        />
        <NavTile icon="key-round" label={t("rover-my-key-title")} onClick={showOwnKey} />
        <Problem text={() => job.error()?.message} />
      </Dialog>
    );
  });
