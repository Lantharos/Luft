import { createEffect, createMemo, createResource, createSignal, untrack } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, openDialog, Problem, Spinner, t, ToggleTile } from "@lantharos/kontur";
import { checkEncryption, encrypt, formatEncrypted, newRecoveryKey, type Drive, type Format, type Volume } from "../../commands.ts";
import { labelLimit, place, volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { createJob } from "../../state/work.ts";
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
  const [auto, setAuto] = createSignal(false);
  const [own, setOwn] = createSignal(drive.removable);
  const found = createResource(
    () => block,
    async () => {
      const check = await checkEncryption(block);
      setAuto(!check.autoUnlock && !drive.removable);
      return check;
    },
  );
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
  const finish = () => {
    const typed = own() ? passphrase.value() : "";
    if (!reformat()) return encrypt(block, secret(), typed, auto());
    const label = (volume.label || name).slice(0, labelLimit("ext4"));
    const format: Format = { filesystem: "ext4", label, passphrase: typed || null, remember: false, erase: false };
    return formatEncrypted(block, format, secret(), auto());
  };
  const next = async () => {
    if (step() === "check") return go("unlock");
    if (step() === "key") return go("summary");
    if (!secret()) keepSecret(await newRecoveryKey());
    go("key");
  };
  const unlockable = () => (own() ? passphrase.ready() : auto());
  return { name, step, go, next, found, failed, blocked, reformat, auto, setAuto, own, setOwn, secret, passphrase, unlockable, finish };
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
  const job = createJob(volume.block, async () => {
    if (step() !== "summary") await plan.next();
    else if (await plan.finish()) close();
  });
  const unchecked = plan.found.error;
  const key = createKept(plan.secret, name);
  const busy = () => job.busy() || key.busy();
  const title = () => {
    if (step() === "unlock") return t("disks-encrypt-unlock");
    if (step() === "key") return t("disks-encrypt-key");
    if (step() === "summary") return t(plan.reformat() ? "disks-encrypt-ready-reformat" : "disks-encrypt-ready");
    if (plan.blocked()) return t("disks-encrypt-blocked", { name });
    return t(plan.reformat() ? "disks-encrypt-reformat" : "disks-encrypt-title", { name });
  };
  const ready = () =>
    ({ check: !!plan.found(), unlock: plan.unlockable(), key: !!key.kept() && !key.busy(), summary: true })[step()];
  const submit = () => {
    if (ready()) job.run();
  };
  const leave = () => !busy() && close();
  const before: Partial<Record<Step, Step>> = { key: "unlock", summary: "key" };
  createEffect(() => {
    if (!volumeOf(volume.block) && !busy()) untrack(close);
  });
  return (
    <Dialog
      size="medium"
      title={title}
      onClose={leave}
      actions={() => {
        const last = step() === "summary";
        if (plan.blocked() || unchecked()) return <Button primary label={t("disks-close")} onClick={leave} />;
        const back = before[step()];
        return (
          <>
            {back ? (
              <Button label={t("disks-back")} disabled={busy} onClick={() => plan.go(back)} />
            ) : (
              <Button label={t("disks-cancel")} disabled={busy} onClick={leave} />
            )}
            <Button
              primary
              destructive={last && plan.reformat()}
              label={t(!last ? "disks-continue" : plan.reformat() ? "disks-encrypt-finish-reformat" : "disks-encrypt-finish")}
              busy={job.busy}
              disabled={() => !ready()}
              onClick={submit}
            />
          </>
        );
      }}
    >
      {() => {
        if (step() === "check") return !unchecked() && <Checked plan={plan} />;
        if (step() === "unlock") return untrack(() => <Unlocking {...{ plan, drive, submit }} />);
        if (step() === "summary") return untrack(() => <Summary {...{ plan, drive }} />);
        return (
          <>
            <view class="text-body text-muted">{t("disks-encrypt-key-description")}</view>
            {key.sheet()}
          </>
        );
      }}
      <Problem text={() => unchecked()?.message ?? job.problem()} />
    </Dialog>
  );
}

export const openTurnOn = (drive: Drive, volume: Volume) =>
  openDialog((close) => <TurnOnDialog drive={drive} volume={volume} close={close} />);
