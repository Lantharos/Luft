import { createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, openDialog, Spinner, t, ToggleTile } from "@lantharos/kontur";
import { labelLimit, place, volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { ask, reasonFor } from "../../state/request.ts";
import type { Drive, DriveCheck, Volume } from "../../state/types.ts";
import { createJob } from "../../state/work.ts";
import { Problem } from "../ask/form.tsx";
import { createPassphrase } from "./newPassphrase.tsx";
import { createKept } from "./recoveryKey.tsx";

const SHORTEST = 8;
type Step = "check" | "unlock" | "key" | "summary";

interface TurnOnProps {
  drive: Drive;
  volume: Volume;
  close: () => void;
}

/** What has to be known before a partition can be encrypted, one thing at a time. */
function createPlan(drive: Drive, volume: Volume) {
  const { block } = volume;
  const name = volumeName(volume);
  const [step, go] = createSignal<Step>("check");
  const [found, find] = createSignal<DriveCheck | null>(null);
  const [auto, setAuto] = createSignal(false);
  const [own, setOwn] = createSignal(drive.removable);
  const [secret, keepSecret] = createSignal("");
  const passphrase = createPassphrase({
    label: t("disks-passphrase"),
    confirm: t("disks-passphrase-confirm"),
    shortest: SHORTEST,
  });
  const reformat = () => found()?.method === "reformat";
  const failed = createMemo(() => {
    const check = found();
    if (!check || check.method === "reformat") return [];
    return check.checks.filter(({ passed }) => !passed).map(({ sentence }) => sentence);
  });
  const blocked = () => found()?.method === "none" || failed().length > 0;
  const check = async () => {
    const check = await ask<DriveCheck>("encryption", "check", { block });
    setAuto(!check.autoUnlock && !drive.removable);
    find(check);
  };
  const encrypt = () => {
    const given = { block, recoveryKey: secret(), autoUnlock: auto() };
    const typed = own() ? passphrase.value() : "";
    if (!reformat()) return ask("encryption", "turnOn", { ...given, passphrase: typed });
    const label = (volume.label || name).slice(0, labelLimit("ext4"));
    const format = { filesystem: "ext4", label, passphrase: typed || null, remember: false, erase: false };
    return ask("encryption", "format", { ...given, format });
  };
  const next = async () => {
    if (step() === "check") return go("unlock");
    if (step() === "key") return go("summary");
    if (!secret()) keepSecret(await ask<string>("encryption", "newKey"));
    go("key");
  };
  const unlockable = () => (own() ? passphrase.ready() : auto());
  return { name, step, go, next, found, check, failed, blocked, reformat, auto, setAuto, own, setOwn, secret, passphrase, unlockable, encrypt };
}
type Plan = ReturnType<typeof createPlan>;

function Checked({ plan }: { plan: Plan }) {
  return () => {
    if (!plan.found())
      return (
        <view class="items-center justify-center py-4">
          <Spinner size={24} color={colors.muted} />
        </view>
      );
    if (plan.blocked())
      return (
        <view class="flex-col gap-3">
          {plan.failed().map((sentence) => (
            <view class="items-start gap-3">
              <Icon name="circle-alert" size={18} color={colors.warning} />
              <view class="grow w-0 text-body">{sentence}</view>
            </view>
          ))}
        </view>
      );
    return (
      <view class="text-body text-muted">
        {t(plan.reformat() ? "disks-encrypt-reformat-description" : "disks-encrypt-description")}
      </view>
    );
  };
}

function Unlocking({ plan, drive, submit }: { plan: Plan; drive: Drive; submit: () => void }) {
  const where = { drive: place(drive) };
  const unavailable = plan.found()!.autoUnlock;
  return (
    <>
      <view class="flex-col gap-2">
        <ToggleTile
          icon="lock-open"
          label={t("disks-encryption-auto-unlock")}
          detail={unavailable || t("disks-encryption-auto-unlock.hint", where)}
          checked={plan.auto}
          disabled={!!unavailable}
          onChange={plan.setAuto}
        />
        <ToggleTile
          icon="rectangle-ellipsis"
          label={t("disks-encrypt-use-passphrase")}
          detail={t("disks-encrypt-use-passphrase.hint", where)}
          checked={plan.own}
          onChange={plan.setOwn}
        />
      </view>
      {() => plan.own() && plan.passphrase.fields(submit, true)}
    </>
  );
}

function Summary({ plan, drive }: { plan: Plan; drive: Drive }) {
  const where = { drive: place(drive) };
  const lines = plan.reformat()
    ? [
        t("disks-encrypt-summary-erased", { name: plan.name }),
        t("disks-encrypt-summary-formatted"),
        plan.auto() && t("disks-encrypt-summary-auto", where),
      ]
    : [
        t("disks-encrypt-summary-background"),
        plan.own() && t("disks-encrypt-summary-until-done"),
        t("disks-encrypt-summary-keep-on", where),
      ];
  return (
    <view class="flex-col gap-3">
      {lines.map((line) => line && <view class="text-body">{line}</view>)}
    </view>
  );
}

function TurnOnDialog({ drive, volume, close }: TurnOnProps) {
  const plan = createPlan(drive, volume);
  const { name, step } = plan;
  const job = createJob(volume.block);
  const key = createKept(plan.secret, name);
  const working = () => job.working() || key.working();
  const title = () => {
    if (step() === "unlock") return t("disks-encrypt-unlock");
    if (step() === "key") return t("disks-encrypt-key");
    if (step() === "summary") return t(plan.reformat() ? "disks-encrypt-ready-reformat" : "disks-encrypt-ready");
    if (plan.blocked()) return t("disks-encrypt-blocked", { name });
    return t(plan.reformat() ? "disks-encrypt-reformat" : "disks-encrypt-title", { name });
  };
  const ready = () =>
    ({ check: !!plan.found(), unlock: plan.unlockable(), key: !!key.kept() && !key.working(), summary: true })[step()];
  const submit = () => {
    if (!ready()) return;
    void job.attempt(() => (step() === "summary" ? plan.encrypt().then(close) : plan.next()));
  };
  const leave = () => !working() && close();
  const before: Partial<Record<Step, Step>> = { key: "unlock", summary: "key" };
  void plan.check().catch((error) => {
    job.explain(reasonFor(error));
    if (!job.problem()) close();
  });
  createEffect(() => {
    if (!volumeOf(volume.block) && !working()) untrack(close);
  });
  return (
    <Dialog
      size="medium"
      title={title}
      onClose={leave}
      actions={() => {
        const last = step() === "summary";
        if (plan.blocked() || job.problem() && !plan.found()) return <Button primary label={t("disks-close")} onClick={leave} />;
        const back = before[step()];
        return (
          <>
            {back ? (
              <Button label={t("disks-back")} disabled={working} onClick={() => plan.go(back)} />
            ) : (
              <Button label={t("disks-cancel")} disabled={working} onClick={leave} />
            )}
            <Button
              primary
              destructive={last && plan.reformat()}
              label={t(!last ? "disks-continue" : plan.reformat() ? "disks-encrypt-finish-reformat" : "disks-encrypt-finish")}
              busy={job.working}
              disabled={() => !ready()}
              onClick={submit}
            />
          </>
        );
      }}
    >
      {() => {
        if (step() === "check") return !(job.problem() && !plan.found()) && <Checked plan={plan} />;
        if (step() === "unlock") return untrack(() => <Unlocking {...{ plan, drive, submit }} />);
        if (step() === "summary") return untrack(() => <Summary {...{ plan, drive }} />);
        return (
          <>
            <view class="text-body text-muted">{t("disks-encrypt-key-description")}</view>
            {key.sheet()}
          </>
        );
      }}
      <Problem text={job.problem} />
    </Dialog>
  );
}

export const openTurnOn = (drive: Drive, volume: Volume) =>
  openDialog((close) => <TurnOnDialog drive={drive} volume={volume} close={close} />);
