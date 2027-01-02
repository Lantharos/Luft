import { Button, closeDialogs, Dialog, t, type PlainMessageId } from "@lantharos/kontur";
import { cancelSigningKey, enrollSigningKey, removeOtherKeys, type Trust } from "../../commands";
import { createJob, step } from "../../shared/dialogs";
import { askToRestart } from "./restart";
import { withoutKey } from "./state";

/** What the blue screen asks for, quoted as it says it. */
function showSteps(code: string, missed: PlainMessageId, removing = false) {
  const steps = [
    t("settings-secure-boot-step-press", { screen: "Press any key to perform MOK management" }),
    t("settings-secure-boot-step-choose", { option: removing ? "Delete MOK" : "Enroll MOK" }),
    t("settings-secure-boot-step-choose", { option: "Continue" }),
    t("settings-secure-boot-step-confirm", {
      question: removing ? "Delete the key(s)?" : "Enroll the key(s)?",
      yes: "Yes",
    }),
    t("settings-secure-boot-step-password", { prompt: "Password:", key: t("settings-security-key-enter") }),
    t("settings-secure-boot-step-choose", { option: "Reboot" }),
  ];
  step(() => (
    <Dialog
      title={t(removing ? "settings-security-key-steps-remove" : "settings-secure-boot-steps")}
      size="large"
      onClose={closeDialogs}
      actions={
        <>
          <Button label={t("settings-security-later")} onClick={closeDialogs} />
          <Button primary label={t("settings-security-restart-now")} onClick={askToRestart} />
        </>
      }
    >
      <view class="flex-col items-center gap-1 bg-raised rounded-group p-4">
        <view class="text-page tabular-nums font-semibold">{code.slice(0, 4) + " " + code.slice(4)}</view>
        <view class="text-body text-muted">{t("settings-secure-boot-code-hint")}</view>
      </view>
      <view class="text-body text-muted">{t("settings-secure-boot-steps-description")}</view>
      <view class="flex-col gap-3">
        {steps.map((text, i) => (
          <view class="gap-3">
            <view class="text-body text-muted font-semibold tabular-nums w-4">{i + 1}</view>
            <view class="grow min-w-0 text-body">{text}</view>
          </view>
        ))}
      </view>
      <view class="text-body text-muted">
        {t("settings-secure-boot-wrong-code", { error: "Password doesn't match", ok: "OK" })}
      </view>
      <view class="text-body text-muted">{t(missed)}</view>
    </Dialog>
  ));
}

function enrollment(pending: boolean, state: string, missed: number) {
  if (pending)
    return {
      title: "settings-secure-boot-pending-title",
      detail: missed ? "settings-secure-boot-missed-description" : "settings-secure-boot-pending-description",
      action: "settings-secure-boot-show-code",
    } as const;
  return {
    title: state === "enrolled" ? "settings-secure-boot-next-title" : "settings-secure-boot-none-title",
    detail: missed ? "settings-secure-boot-gave-up-description" : "settings-secure-boot-none-description",
    action: missed ? "settings-security-try-again" : "settings-protection-set-up",
  } as const;
}

export function enroll({ signingKey, startup, disk }: Trust, pending: boolean) {
  const { title, detail, action } = enrollment(pending, signingKey.state, signingKey.missed);
  const missed = disk.trusted ? "settings-secure-boot-missed-note-trusted" : "settings-secure-boot-missed-note";
  step(() => {
    const cancelling = createJob(async () => {
      await cancelSigningKey();
      closeDialogs();
    });
    const job = createJob(async () => showSteps(await enrollSigningKey(), missed));
    const finish = () => {
      if (!cancelling.busy()) job.finish();
    };
    return (
      <Dialog
        title={t(title)}
        onClose={finish}
        actions={
          <>
            {pending && (
              <Button
                label={t("settings-protection-cancel")}
                busy={cancelling.busy}
                disabled={job.busy}
                onClick={() => cancelling.run()}
              />
            )}
            <Button primary busy={job.busy} disabled={cancelling.busy} label={t(action)} onClick={() => job.run()} />
          </>
        }
      >
        <view class="text-body">{t(detail)}</view>
        {startup.withoutKey && <view class="text-body text-muted">{t(withoutKey(disk))}</view>}
        {cancelling.problem}
        {job.problem}
      </Dialog>
    );
  });
}

export function removeKeys(keys: string[]) {
  step(() => {
    const job = createJob(async () =>
      showSteps(await removeOtherKeys(), "settings-security-key-steps-remove-missed", true),
    );
    return (
      <Dialog
        title={t("settings-security-key-steps-remove")}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-protection-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button
              label={t("settings-protection-remove")}
              primary
              destructive
              busy={job.busy}
              onClick={() => job.run()}
            />
          </>
        }
      >
        <view class="text-body text-muted">{t("settings-security-key-steps-remove-description")}</view>
        <view class="flex-col gap-2">
          {keys.map((key) => (
            <view class="text-body font-medium">{key}</view>
          ))}
        </view>
        {job.problem}
      </Dialog>
    );
  });
}
