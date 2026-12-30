import { createSignal } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@luft/kontur";
import { Group, heading } from "../controls";
import { jump } from "../sections/shared";
import { close, confirm, openDialog, perform, task } from "./action";
import { checkKey, showKey, unlock } from "./key";
import type { Disk } from "./encryption";

function extraKey(key: string | null) {
  if (!key) close();
  else
    showKey({
      key,
      required: true,
      title: t("settings-recovery-fresh-title"),
      description: t("settings-encryption-new-key-description"),
    });
}

function replace() {
  unlock(
    "settings-recovery-replace-title",
    "settings-recovery-replace-description",
    "settings-recovery-replace-key",
    { action: "replace" },
    (key) => {
      if (key)
        showKey({
          key,
          required: true,
          title: t("settings-recovery-fresh-title"),
          description: t("settings-recovery-fresh-description"),
        });
      else close();
    },
  );
}

function pinFields(change: boolean, relink = false) {
  openDialog(() => {
    const [pin, set] = createSignal("");
    const [again, repeat] = createSignal("");
    const ready = () => /^\d{6,20}$/.test(pin()) && pin() === again();
    const title = relink
      ? "settings-encryption-relink-title"
      : change
        ? "settings-encryption-change-pin-title"
        : "settings-encryption-add-pin-title";
    const label = relink
      ? "settings-encryption-relink"
      : change
        ? "settings-encryption-change-pin"
        : "settings-encryption-add-pin";
    const description = relink
      ? "settings-encryption-relink-pin-description"
      : change
        ? "settings-encryption-change-pin-description"
        : "settings-encryption-add-pin-description";
    const submit = () => {
      if (ready()) unlock(title, description, label, { action: "setup", pin: pin() }, extraKey);
    };
    return (
      <Dialog
        title={t(title)}
        onClose={close}
        actions={
          <Button primary disabled={() => !ready()} label={t("settings-protection-continue")} onClick={submit} />
        }
      >
        <view class="text-body text-muted">{t("settings-encryption-pin-length", { min: 6, max: 20 })}</view>
        <TextField
          secret
          autoFocus
          label={t(change ? "settings-encryption-new-pin-field" : "settings-encryption-pin-field")}
          value={pin}
          onChange={set}
        />
        <TextField
          secret
          label={t("settings-encryption-confirm-field")}
          value={again}
          onChange={repeat}
          onSubmit={submit}
        />
        {() =>
          /\D/.test(pin()) ? (
            <view class="text-body text-muted">{t("settings-encryption-pin-digits-only")}</view>
          ) : (
            again() &&
            pin() !== again() && <view class="text-body text-muted">{t("settings-encryption-pins-differ")}</view>
          )
        }
      </Dialog>
    );
  });
}

export function unlocking(disk: Disk, usable: boolean, secure: boolean) {
  const chip = disk.unlock.includes("tpm");
  const pin = disk.unlock.includes("pin");
  return (
    <>
      {chip && (disk.secureBootChanged || disk.tpmRefused) && (
        <Group>
          {disk.secureBootChanged
            ? jump(t("settings-encryption-starts-differently"), () =>
                confirm(
                  "settings-encryption-starts-differently",
                  "settings-encryption-starts-differently-description",
                  "settings-encryption-confirm",
                  { action: "accept" },
                ),
              )
            : jump(t("settings-encryption-relink-title"), () =>
                pin
                  ? pinFields(true, true)
                  : unlock(
                      "settings-encryption-relink-title",
                      "settings-encryption-relink-description",
                      "settings-encryption-relink",
                      { action: "setup", pin: "" },
                      extraKey,
                    ),
              )}
        </Group>
      )}
      {(chip || usable) && (
        <>
          {heading("settings-encryption-unlock-title")}
          <Group>
            {chip ? (
              <>
                {jump(t("settings-encryption-stop-chip"), () =>
                  unlock(
                    "settings-encryption-stop-chip-title",
                    disk.unlock.includes("passphrase")
                      ? "settings-encryption-stop-chip-passphrase"
                      : "settings-encryption-stop-chip-recovery-key",
                    "settings-encryption-stop-chip",
                    { action: "forget" },
                  ),
                )}
                {jump(t(pin ? "settings-encryption-change-pin" : "settings-encryption-add-pin-row"), () =>
                  pinFields(pin),
                )}
                {pin &&
                  jump(t("settings-encryption-remove-pin"), () =>
                    unlock(
                      "settings-encryption-remove-pin-title",
                      "settings-encryption-remove-pin-description",
                      "settings-encryption-remove-pin",
                      { action: "setup", pin: "" },
                      extraKey,
                    ),
                  )}
              </>
            ) : secure ? (
              jump(t("settings-encryption-chip-unlock"), () =>
                unlock(
                  "settings-encryption-chip-unlock",
                  "settings-encryption-chip-setup-description",
                  "settings-protection-set-up",
                  { action: "setup", pin: "" },
                  extraKey,
                ),
              )
            ) : (
              <view class="text-body text-muted py-2">{t("settings-encryption-chip-needs-secure-boot")}</view>
            )}
          </Group>
        </>
      )}
      {heading("settings-recovery-title")}
      <Group>
        <view class="text-body text-muted pt-2">
          {t(disk.olderRecoveryKey ? "settings-recovery-older-description" : "settings-recovery-description")}
        </view>
        <view class="gap-2 py-3 flex-wrap">
          {disk.recoveryKeyStored && (
            <Button
              label={t("settings-recovery-show")}
              onClick={() =>
                perform<string>("settings-recovery-shown-title", { action: "show" }, (key) =>
                  showKey({
                    key,
                    title: t("settings-recovery-shown-title"),
                    description: t("settings-recovery-shown-description"),
                  }),
                )
              }
            />
          )}
          <Button
            label={t("settings-recovery-check")}
            onClick={() => checkKey(disk.recoveryKeyStored, disk.olderRecoveryKey)}
          />
          <Button label={t("settings-recovery-replace")} onClick={replace} />
        </view>
      </Group>
    </>
  );
}

function ready(key: string, passphrase: string) {
  openDialog(() => {
    const job = task();
    const submit = () =>
      job.run<boolean>({ action: "onBattery" }, (battery) => {
        if (battery) job.fail(t("settings-encryption-check-on-battery"));
        else job.run({ action: "encrypt", key, passphrase });
      });
    return (
      <Dialog
        title={t("settings-encryption-ready-title")}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-about-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button label={t("settings-encryption-encrypt")} primary busy={job.busy} onClick={submit} />
          </>
        }
      >
        <view>{t("settings-encryption-summary-room")}</view>
        <view class="text-body text-muted">{t("settings-encryption-summary-background")}</view>
        <view class="text-body text-muted">
          {t(passphrase ? "settings-encryption-summary-recovery-key" : "settings-encryption-summary-chip")}
        </view>
        {job.message}
      </Dialog>
    );
  });
}

function passphrase(key: string) {
  openDialog(() => {
    const [pass, set] = createSignal("");
    const [again, repeat] = createSignal("");
    const valid = () => pass().length >= 8 && pass() === again();
    const submit = () => {
      if (valid()) ready(key, pass());
    };
    return (
      <Dialog
        title={t("settings-encryption-unlock-title")}
        onClose={close}
        actions={
          <Button primary label={t("settings-protection-continue")} disabled={() => !valid()} onClick={submit} />
        }
      >
        <view>{t("settings-encryption-unlock-passphrase")}</view>
        <TextField secret autoFocus label={t("ui-passphrase-field")} value={pass} onChange={set} />
        <TextField secret label={t("ui-passphrase-confirm")} value={again} onChange={repeat} onSubmit={submit} />
        <view class="text-body text-muted">
          {() => t(again() && pass() !== again() ? "ui-passphrase-mismatch" : "settings-passphrase-length")}
        </view>
      </Dialog>
    );
  });
}

export function turnOn(chip: boolean) {
  openDialog(() => {
    const job = task();
    const submit = () =>
      job.run<boolean>({ action: "onBattery" }, (battery) => {
        if (battery) job.fail(t("settings-encryption-check-on-battery"));
        else
          job.run<string>({ action: "generate" }, (key) =>
            showKey({
              key,
              title: t("settings-encryption-save-key-title"),
              description: t("settings-encryption-save-key-description"),
              next: () => (chip ? ready(key, "") : passphrase(key)),
            }),
          );
      });
    return (
      <Dialog
        title={t("settings-encryption-turn-on-title")}
        onClose={job.finish}
        actions={<Button primary busy={job.busy} label={t("settings-protection-continue")} onClick={submit} />}
      >
        <view>{t("settings-encryption-turn-on-description")}</view>
        <view class="text-body text-muted">
          {t(chip ? "settings-encryption-unlock-chip" : "settings-encryption-unlock-passphrase")}
        </view>
        {job.message}
      </Dialog>
    );
  });
}
