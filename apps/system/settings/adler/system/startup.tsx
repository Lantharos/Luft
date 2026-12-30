import { Button, Dialog, t } from "@luft/kontur";
import type { Trust } from "../types";
import { Group, heading, row } from "../controls";
import { computer, info, jump } from "../sections/shared";
import { scroll } from "../connections/common";
import { close, confirm, openDialog, perform, task } from "./action";

export type StartupState = Pick<Trust, "secureBoot" | "signingKey" | "startup" | "tpm" | "antiCheat">;
const restart = () =>
  confirm("settings-restart", "settings-restart-description", "settings-security-restart-now", {
    action: "restart",
  });

function instructions(code: string, removing: boolean) {
  const option = removing ? "Delete MOK" : "Enroll MOK";
  const steps = [
    t("settings-secure-boot-step-press", { screen: "Press any key to perform MOK management" }),
    t("settings-secure-boot-step-choose", { option }),
    t("settings-secure-boot-step-choose", { option: "Continue" }),
    t("settings-secure-boot-step-confirm", {
      question: removing ? "Delete the key(s)?" : "Enroll the key(s)?",
      yes: "Yes",
      no: "No",
    }),
    t("settings-secure-boot-step-password", { prompt: "Password:", key: t("settings-security-key-enter") }),
    t("settings-secure-boot-step-choose", { option: "Reboot" }),
  ];
  openDialog(() => (
    <Dialog
      title={t(removing ? "settings-security-key-steps-remove" : "settings-secure-boot-steps")}
      size="large"
      onClose={close}
      actions={
        <>
          <Button label={t("settings-security-later")} onClick={close} />
          <Button primary label={t("settings-security-restart-now")} onClick={restart} />
        </>
      }
    >
      <view class="flex-col items-center gap-1">
        <view class="text-page tabular-nums font-semibold">{code.slice(0, 4) + " " + code.slice(4)}</view>
        <view class="text-body text-muted">{t("settings-secure-boot-code-hint")}</view>
      </view>
      {scroll(
        <>
          <view class="text-body text-muted">{t("settings-secure-boot-steps-description")}</view>
          {steps.map((value, i) => (
            <view class="gap-3">
              <view class="text-muted text-body font-semibold">{i + 1}</view>
              <view class="grow min-w-0 text-body">{value}</view>
            </view>
          ))}
          <view class="text-body text-muted">
            {t("settings-secure-boot-wrong-code", { error: "Password doesn't match", ok: "OK" })}
          </view>
          <view class="text-body text-muted">
            {t(removing ? "settings-security-key-steps-remove-missed" : "settings-secure-boot-missed-note")}
          </view>
        </>,
        295,
      )}
    </Dialog>
  ));
}

function enrollment(state: StartupState, encrypted: boolean, pending: boolean) {
  const key = state.signingKey;
  const title = pending
    ? "settings-secure-boot-pending-title"
    : key.state === "enrolled"
      ? "settings-secure-boot-next-title"
      : "settings-secure-boot-none-title";
  const detail = pending
    ? key.missed
      ? "settings-secure-boot-missed-description"
      : "settings-secure-boot-pending-description"
    : key.missed
      ? "settings-secure-boot-gave-up-description"
      : "settings-secure-boot-none-description";
  openDialog(() => {
    const job = task();
    return (
      <Dialog
        title={t(title)}
        onClose={job.finish}
        actions={
          <>
            {pending && (
              <Button
                label={t("settings-protection-cancel")}
                disabled={job.busy}
                onClick={() => job.run({ action: "cancelEnrollment" })}
              />
            )}
            <Button
              primary
              busy={job.busy}
              label={t(
                pending
                  ? "settings-secure-boot-show-code"
                  : key.missed
                    ? "settings-security-try-again"
                    : "settings-protection-set-up",
              )}
              onClick={() => job.run<string>({ action: "enrollSigningKey" }, (code) => instructions(code, false))}
            />
          </>
        }
      >
        <view class="text-body">{t(detail)}</view>
        {state.startup.withoutKey && (
          <view class="text-body text-muted">
            {t(encrypted ? "settings-secure-boot-without-key" : "settings-secure-boot-without-key-unencrypted")}
          </view>
        )}
        {job.message}
      </Dialog>
    );
  });
}

function remove(keys: string[]) {
  openDialog(() => {
    const job = task();
    return (
      <Dialog
        title={t("settings-security-key-steps-remove")}
        size="medium"
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-protection-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button
              label={t("settings-protection-remove")}
              primary
              destructive
              busy={job.busy}
              onClick={() => job.run<string>({ action: "removeOtherKeys" }, (code) => instructions(code, true))}
            />
          </>
        }
      >
        <view class="text-body text-muted">{t("settings-security-key-steps-remove-description")}</view>
        {scroll(
          keys.map((key) => <view class="text-body font-medium">{key}</view>),
          Math.min(160, keys.length * 40),
        )}
        {job.message}
      </Dialog>
    );
  });
}

export function startupControls(state: StartupState, encrypted: boolean) {
  const { signingKey: key, secureBoot, startup, tpm, antiCheat } = state;
  const next = key.state === "enrolled" && key.nextKey ? key.nextKey : key.state;
  const pending = next === "pending";
  const readiness =
    secureBoot !== "on"
      ? "settings-secure-boot-off"
      : pending
        ? "settings-secure-boot-pending-title"
        : next === "enrolled"
          ? "settings-secure-boot-ready"
          : "settings-secure-boot-not-set-up";
  const request = secureBoot === "on" && next !== "enrolled" && (pending || key.available) && !computer().preview;
  const missing = antiCheat.requirements.find((item) => !item.met)?.missing;
  const install = () =>
    confirm(
      "settings-security-signed-startup",
      "settings-security-signed-startup-purpose",
      "settings-protection-turn-on",
      {
        action: "installSignedStartup",
      },
    );
  const signed = startup.installed || (startup.available && !startup.withoutKey && key.state === "enrolled");
  if (!signed && secureBoot === "unsupported" && !tpm.usable && !antiCheat.requirements.length) return;
  return (
    <>
      {heading("settings-security-protections")}
      <Group>
        {secureBoot !== "unsupported" &&
          (request
            ? jump(t("settings-security-secure-boot"), () => enrollment(state, encrypted, pending), t(readiness))
            : info("settings-security-secure-boot", t(readiness)))}
        {startup.installed
          ? startup.measured
            ? info("settings-security-signed-startup", t("settings-security-signed-startup-on"))
            : row(
                t("settings-security-signed-startup"),
                <Button label={t("settings-protection-restart")} onClick={restart} />,
              )
          : signed &&
            row(
              t("settings-security-signed-startup"),
              <Button label={t("settings-protection-turn-on")} onClick={install} />,
            )}
        {tpm.usable && info("settings-security-chip", t("settings-security-chip-description"))}
        {antiCheat.requirements.length > 0 && (
          <view class="gap-3 py-3 items-center flex-wrap">
            <view class="flex-col grow w-0 min-w-[180px] gap-1">
              <view class="font-medium text-label">
                {t(missing ? "settings-security-anti-cheat" : "settings-security-anti-cheat-ready")}
              </view>
              <view class="text-body text-muted">
                {key.removingOtherKeys
                  ? t("settings-security-anti-cheat-removing")
                  : missing ||
                    t(
                      antiCheat.usesLuftKey
                        ? "settings-security-anti-cheat-luft-key"
                        : "settings-security-anti-cheat-ready-description",
                    )}
              </view>
            </view>
            {key.removingOtherKeys ? (
              <>
                <Button
                  label={t("settings-protection-cancel")}
                  onClick={() => perform("settings-security-anti-cheat", { action: "keepOtherKeys" })}
                />
                <Button label={t("settings-protection-restart")} onClick={restart} />
              </>
            ) : (
              key.otherKeys.length > 0 && (
                <Button label={t("settings-protection-remove")} onClick={() => remove(key.otherKeys)} />
              )
            )}
          </view>
        )}
      </Group>
    </>
  );
}
