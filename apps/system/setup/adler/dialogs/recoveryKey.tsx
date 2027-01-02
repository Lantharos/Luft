import { createSignal, createTask, For } from "@lantharos/adler";
import { Button, bytes, Dialog, Icon, NavTile, openDialog, Spinner, t, Tiles } from "@lantharos/kontur";
import { DrivePicture } from "../../../disks/adler/drawings/drive.tsx";
import { createWordCheck, RecoveryWords } from "../../../settings/adler/protection/encryption/words.tsx";
import { keyDrives, printKey, saveKey, type KeyDrive } from "../commands.ts";
import { report } from "../state/report.ts";

/** Saves the key on whichever USB drive is picked. */
const saveToDrive = (key: string, saved: () => void) =>
  openDialog((close) => {
    const [onto, pick] = createSignal("");
    const saving = createTask(async ({ block }: KeyDrive) => {
      pick(block);
      await saveKey(key, block);
      saved();
      close();
    });
    return (
      <Dialog title={t("setup-protect-usb-title")} onClose={close}>
        {() =>
          keyDrives()?.length ? (
            <view class="flex-col gap-2">
              <For each={() => keyDrives()!} by={({ block }) => block}>
                {(drive) => (
                  <NavTile
                    icon="usb"
                    label={drive().name}
                    value={bytes(drive().size)}
                    trailing={() => saving.busy() && onto() === drive().block && <Spinner />}
                    onClick={() => !saving.busy() && void saving.run(drive())}
                  />
                )}
              </For>
            </view>
          ) : (
            <view class="flex-col items-center justify-center gap-5 rounded-group bg-raised" style={{ height: 180 }}>
              <DrivePicture kind="usb" small />
              <view class="text-body font-medium">{t("setup-protect-plug-in")}</view>
            </view>
          )
        }
        {() => saving.error() && <view class="text-body text-danger">{saving.error()!.message}</view>}
      </Dialog>
    );
  });

const check = (key: string, done: () => Promise<unknown>) =>
  openDialog((close) => {
    const answers = createWordCheck(key.split(" "));
    const finishing = createTask(() => done().then(close));
    const submit = () => answers.ready() && !finishing.busy() && finishing.run();
    const back = () => {
      if (finishing.busy()) return;
      close();
      keepKey(key, done);
    };
    return (
      <Dialog
        title={t("ui-recovery-key-check-title")}
        onClose={back}
        actions={
          <>
            <Button label={t("setup-back")} disabled={finishing.busy} onClick={back} />
            <Button
              primary
              label={t("setup-continue")}
              busy={finishing.busy}
              disabled={() => !answers.ready()}
              onClick={submit}
            />
          </>
        }
      >
        {answers.fields(submit)}
        {() => finishing.error() && <view class="text-body text-danger">{finishing.error()!.message}</view>}
      </Dialog>
    );
  });

/** Shows a new recovery key to be kept, and goes on once a few of its words are typed. */
export const keepKey = (key: string, done: () => Promise<unknown>) =>
  openDialog((close) => {
    const [saved, save] = createSignal(false);
    const [printed, print] = createSignal(false);
    const printing = createTask(() =>
      printKey(key).then((sent) => print((before) => before || sent), report(t("ui-recovery-key-print-failed"))),
    );
    return (
      <Dialog
        title={t("setup-recovery-title")}
        size="medium"
        onClose={close}
        actions={() => (
          <Button
            primary
            label={t(saved() || printed() ? "setup-continue" : "ui-recovery-key-written")}
            onClick={() => {
              close();
              check(key, done);
            }}
          />
        )}
      >
        <RecoveryWords words={key.split(" ")} />
        <Tiles columns={2} narrowest={180}>
          <NavTile
            icon="usb"
            label={t("setup-protect-usb-short")}
            hint={t("setup-protect-usb-rest")}
            trailing={() => <Icon name={saved() ? "check" : "chevron-right"} size={14} />}
            onClick={() => saveToDrive(key, () => save(true))}
          />
          <NavTile
            icon="printer"
            label={t("setup-protect-print-short")}
            hint={t("setup-protect-print-away")}
            trailing={() => (printing.busy() ? <Spinner /> : printed() && <Icon name="check" size={14} />)}
            onClick={() => !printing.busy() && void printing.run()}
          />
        </Tiles>
      </Dialog>
    );
  });
