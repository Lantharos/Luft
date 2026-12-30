import { Button, closeDialogs, Dialog, t } from "@luft/kontur";
import { field } from "../shared/form";
import { step, task } from "../system/action";
import { showKey } from "./key";

const PASSPHRASE = 8;

/** Encrypting takes hours, so it never starts on battery. */
function onceCharging(job: ReturnType<typeof task>, go: () => void) {
  job.run<boolean>({ action: "onBattery" }, (battery) => {
    if (battery) job.fail(t("settings-encryption-check-on-battery"));
    else go();
  });
}

function ready(key: string, passphrase: string) {
  step(() => {
    const job = task();
    const submit = () => onceCharging(job, () => job.run({ action: "encrypt", key, passphrase }));
    return (
      <Dialog
        title={t("settings-encryption-ready-title")}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button label={t("settings-encryption-encrypt")} primary busy={job.busy} onClick={submit} />
          </>
        }
      >
        <view class="text-body">{t("settings-encryption-summary-room")}</view>
        <view class="text-body text-muted">{t("settings-encryption-summary-background")}</view>
        <view class="text-body text-muted">
          {t(passphrase ? "settings-encryption-summary-recovery-key" : "settings-encryption-summary-chip")}
        </view>
        {job.problem}
      </Dialog>
    );
  });
}

function passphrase(key: string) {
  step(() => {
    const first = field("ui-passphrase-field", "", {
      secret: true,
      check: () => first.raw().length < PASSPHRASE && "settings-passphrase-length",
    });
    const again = field("ui-passphrase-confirm", "", {
      secret: true,
      check: () => again.raw() !== first.raw() && "ui-passphrase-mismatch",
    });
    const valid = () => first.raw().length >= PASSPHRASE && again.raw() === first.raw();
    const submit = () => {
      if (valid()) ready(key, first.raw());
    };
    return (
      <Dialog
        title={t("settings-encryption-unlock-title")}
        onClose={closeDialogs}
        actions={<Button primary label={t("settings-protection-continue")} disabled={() => !valid()} onClick={submit} />}
      >
        <view class="text-body text-muted">{t("settings-encryption-unlock-passphrase")}</view>
        {first.render(submit, true)}
        {again.render(submit)}
      </Dialog>
    );
  });
}

export function turnOn(chip: boolean) {
  step(() => {
    const job = task();
    const save = (key: string) =>
      showKey({
        key,
        title: t("settings-encryption-save-key-title"),
        description: t("settings-encryption-save-key-description"),
        next: () => (chip ? ready(key, "") : passphrase(key)),
      });
    return (
      <Dialog
        title={t("settings-encryption-turn-on-title")}
        onClose={job.finish}
        actions={
          <Button
            primary
            busy={job.busy}
            label={t("settings-protection-continue")}
            onClick={() => onceCharging(job, () => job.run({ action: "generate" }, save))}
          />
        }
      >
        <view class="text-body">{t("settings-encryption-turn-on-description")}</view>
        <view class="text-body text-muted">
          {t(chip ? "settings-encryption-unlock-chip" : "settings-encryption-unlock-passphrase")}
        </view>
        {job.problem}
      </Dialog>
    );
  });
}
