import { createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { Button, Dialog, Meter, NavTile, openDialog, Problem, t, ToggleTile } from "@lantharos/kontur";
import {
  decrypt,
  forgetPassphrase,
  newRecoveryKey,
  pauseEncryption,
  remembersPassphrase,
  resumeEncryption,
  setUpUnlocking,
  showRecoveryKey,
  type Drive,
  type Volume,
} from "../../commands.ts";
import { place, volumeName } from "../../format.ts";
import { encryptionOf, isEncrypted, protection, volumeOf } from "../../state/drives.ts";
import { createActions } from "../../state/work.ts";
import { confirm } from "../ask/confirm.tsx";
import { withKey } from "../ask/key.tsx";
import { openPassphrase } from "./passphrase.tsx";
import { advancing, changing, progressSentence } from "./progress.ts";
import { openRecoveryKey } from "./recoveryKey.tsx";

interface ManageProps {
  drive: Drive;
  volume: Volume;
  close: () => void;
}

/** Continues encrypting, which needs a key once the computer was off in between. */
export const resume = (volume: Volume) =>
  withKey({
    about: volume.block,
    title: volumeName(volume),
    action: t("disks-action-resume"),
    work: (unlock) => resumeEncryption(volume.uuid, unlock),
  });

const pause = ({ uuid }: Volume) => pauseEncryption(uuid);

const turnOff = (volume: Volume) => {
  const name = volumeName(volume);
  const action = t("disks-encryption-turn-off");
  const about = volume.block;
  const title = t("disks-encryption-turn-off-title", { name });
  const work = () => withKey({ about, title, action, work: (unlock) => decrypt(about, unlock) });
  confirm({ about, title, detail: t("disks-encryption-turn-off-description"), action, work });
};

function ManageDialog({ drive, volume, close }: ManageProps) {
  const { block, uuid } = volume;
  const name = volumeName(volume);
  const encryption = createMemo(() => encryptionOf(volumeOf(block) ?? volume));
  const busy = createMemo(() => changing(encryption()));
  const running = createMemo(() => (busy() ? advancing(encryption()) : null));
  const title = () => {
    if (!busy()) return t("disks-encryption-title", { name });
    const decrypting = encryption()!.change === "decrypt";
    return t(decrypting ? "disks-encryption-title-decrypting" : "disks-encryption-title-encrypting", { name });
  };
  const [remembered, remember] = createSignal(false);
  const job = createActions(block);
  const unavailable = () => (protection().available ? protection().autoUnlock : t("disks-encryption-unavailable"));
  const set = (recoveryKey: string, autoUnlock: boolean, done?: () => void) =>
    withKey({
      about: block,
      title: name,
      action: t("disks-continue"),
      work: (unlock) => setUpUnlocking(block, unlock, recoveryKey, autoUnlock),
      done,
    });
  const showKey = () =>
    job.run(async () => openRecoveryKey({ secret: await showRecoveryKey(uuid), name, fresh: false }));
  const addKey = () =>
    job.run(async () => {
      const secret = await newRecoveryKey();
      await set(secret, encryption()?.autoUnlock ?? false, () => openRecoveryKey({ secret, name, fresh: true }));
    });
  const forget = () => job.run(() => forgetPassphrase(block).then(() => remember(false)));
  void remembersPassphrase(block).then(remember);
  createEffect(() => {
    const shown = volumeOf(block);
    if (!shown || !isEncrypted(shown)) untrack(close);
  });
  const held = () => job.busy() || busy();
  const stored = () => !!encryption()?.recoveryKeyStored;
  const leave = () => !job.busy() && close();
  return (
    <Dialog
      size="medium"
      title={title}
      onClose={leave}
      actions={
        <>
          {() =>
            protection().available &&
            !busy() &&
            !drive.removable && (
              <>
                <Button
                  destructive
                  label={t("disks-encryption-turn-off-more")}
                  disabled={job.busy}
                  onClick={() => turnOff(volume)}
                />
                <view class="grow" />
              </>
            )
          }
          {() => {
            const goes = running();
            return (
              goes !== null && (
                <Button
                  label={t(goes ? "disks-action-pause" : "disks-action-resume")}
                  busy={job.busy}
                  onClick={() => job.run(() => (goes ? pause(volume) : resume(volume)))}
                />
              )
            );
          }}
          <Button primary label={t("disks-done")} disabled={job.busy} onClick={leave} />
        </>
      }
    >
      {() =>
        busy() && (
          <view class="flex-col gap-2.5">
            <view class="h-1.5">
              <Meter label={name} fraction={() => encryption()?.progress ?? 0} />
            </view>
            <view class="text-body text-muted">{() => encryption() && progressSentence(encryption()!)}</view>
          </view>
        )
      }
      <view class="flex-col gap-2">
        {() => (
          <ToggleTile
            icon="lock-open"
            label={t("disks-encryption-auto-unlock")}
            detail={unavailable() || t("disks-encryption-auto-unlock.hint", { drive: place(drive) })}
            checked={() => !!encryption()?.autoUnlock}
            disabled={() => !!unavailable() || held()}
            onChange={(on) => job.run(() => set("", on))}
          />
        )}
        {() =>
          protection().available && (
            <NavTile
              icon="file-text"
              label={t("disks-encryption-recovery-key")}
              value={t(stored() ? "disks-encryption-recovery-key-show" : "disks-encryption-recovery-key-new")}
              disabled={() => (stored() ? job.busy() : held())}
              onClick={() => (stored() ? showKey() : addKey())}
            />
          )
        }
        <NavTile
          icon="rectangle-ellipsis"
          label={t("disks-encryption-passphrase")}
          value={t("disks-encryption-passphrase-change")}
          disabled={held}
          onClick={() => openPassphrase(volume)}
        />
        {() =>
          remembered() && (
            <NavTile
              icon="key-round"
              label={t("disks-encryption-saved")}
              trailing={<Button label={t("disks-encryption-forget")} disabled={job.busy} onClick={() => forget()} />}
            />
          )
        }
      </view>
      <Problem text={job.problem} />
    </Dialog>
  );
}

export const openManage = (drive: Drive, volume: Volume) =>
  openDialog((close) => <ManageDialog drive={drive} volume={volume} close={close} />);
