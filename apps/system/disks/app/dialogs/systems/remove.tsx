import { batch, createMemo, createSignal } from "@lantharos/adler";
import { Button, bytes, Dialog, notify, openDialog, Problem, t } from "@lantharos/kontur";
import { giveBack, mount, openFolder, removeSystem, type OtherSystem, type Removed, type SystemStep } from "../../commands.ts";
import { createAt } from "../../editor/edits.ts";
import { inner } from "../../format.ts";
import { driveOf, openPart, volumeOf } from "../../state/drives.ts";
import { createJob, run } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Steps, type StepState } from "../ask/steps.tsx";
import { roomKey } from "./give.tsx";
import { askToGrow, sayGrown } from "./grow.ts";
import { keyOf, shortName, whatGoes } from "./names.ts";

const openFiles = (system: OtherSystem) =>
  run(system.id, async () => {
    const volume = volumeOf(system.files!);
    const path = (volume && inner(volume).mountPoints[0]) ?? (await mount(system.files!));
    if (path) await openFolder(path);
  });

interface GiveBackProps {
  title: string;
  removed: Removed;
  close: () => void;
}

/** Offers Windows the space a system next to it has left. */
function GiveBackDialog({ title, removed, close }: GiveBackProps) {
  const { block, size } = removed.giveBack!;
  const { busy, problem, run } = createJob("give-back", async () => {
    if (await giveBack(block, size)) close();
  });
  const leave = () => !busy() && close();
  const make = () => {
    close();
    createAt(driveOf(removed.drive)!, removed.free!);
  };
  return (
    <Dialog
      size="medium"
      title={title}
      onClose={leave}
      actions={
        <>
          <Button label={t("disks-make-partition")} disabled={busy} onClick={make} />
          <Button primary label={t("disks-remove-give-back")} busy={busy} onClick={run} />
        </>
      }
    >
      <view class="text-body text-muted">{t("disks-remove-free-windows", { size: bytes(removed.free!.size) })}</view>
      <Problem text={problem} />
    </Dialog>
  );
}

/** Says what became of the space, and offers what can be done with it. */
function follow({ name }: OtherSystem, removed: Removed) {
  const gone = t("disks-remove-title", { phase: "done", name });
  if (removed.free) openPart(removed.drive, roomKey(removed.free));
  if (removed.needsKey) askToGrow(gone, t("disks-remove-key"));
  else if (removed.free && removed.giveBack)
    openDialog((close) => <GiveBackDialog title={gone} removed={removed} close={close} />);
  else if (removed.grown) sayGrown(removed.grown);
  else notify({ title: gone, icon: "circle-check" });
}

function RemoveDialog({ system, close }: { system: OtherSystem; close: () => void }) {
  const { name } = system;
  const [step, go] = createSignal<string | null>(null);
  const [growing, grow] = createSignal(false);
  const steps = createMemo(() => [
    ...whatGoes(system),
    ...(growing() ? [{ key: "grow", icon: "expand" as const, label: t("disks-system-step-grow") }] : []),
  ]);
  const reach = (reached: SystemStep) =>
    batch(() => {
      if (reached.kind === "grow") grow(true);
      go(keyOf(reached));
    });
  const job = createJob(system.id, async () => {
    const removed = await removeSystem(system.id, reach);
    if (removed) {
      close();
      follow(system, removed);
    } else if (step()) throw new Error(t("disks-admin-needed"));
  });
  const at = () => steps().findIndex(({ key }) => key === step());
  const failed = () => !!step() && !job.busy();
  const state = (index: number): StepState => {
    if (index < at()) return "done";
    if (index > at()) return "planned";
    return job.busy() ? "running" : "failed";
  };
  const phase = () => (job.busy() ? "working" : failed() ? "failed" : "confirm");
  return (
    <Form
      destructive
      size="medium"
      title={() => t("disks-remove-title", { phase: phase(), name })}
      action={t("disks-remove-action", { name: shortName(system) })}
      over={failed}
      aside={
        system.files &&
        !system.bitlocker && (
          <>
            {() => !step() && <Button label={t("disks-remove-open")} disabled={job.busy} onClick={() => openFiles(system)} />}
            <view class="grow" />
          </>
        )
      }
      submit={job.run}
      {...{ job, close }}
    >
      {() => !step() && <view class="text-body text-muted">{t("disks-remove-deleted-files")}</view>}
      {() => <Steps steps={steps()} state={state} />}
      {() => {
        if (job.busy()) return <view class="text-body text-muted">{t("disks-keep-on")}</view>;
        if (step()) return null;
        if (system.bitlocker) return <view class="text-body text-danger">{t("disks-remove-bitlocker")}</view>;
        return system.files && <view class="text-body text-muted">{t("disks-remove-copy-first")}</view>;
      }}
    </Form>
  );
}

export const openRemove = (system: OtherSystem) =>
  openDialog((close) => <RemoveDialog system={system} close={close} />);
