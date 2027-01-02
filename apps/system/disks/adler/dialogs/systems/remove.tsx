import { createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Button, bytes, Dialog, notify, openDialog, Problem, t } from "@lantharos/kontur";
import { createAt } from "../../editor/edits.ts";
import { inner } from "../../format.ts";
import { driveOf, openPart, volumeOf } from "../../state/drives.ts";
import { ask, askToOpen, cancelled, reasonFor } from "../../state/request.ts";
import type { OtherSystem, RemovalStep, Removed } from "../../state/types.ts";
import { createJob, run } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Steps, type StepState } from "../ask/steps.tsx";
import { roomKey } from "./give.tsx";
import { askToGrow, sayGrown } from "./grow.ts";
import { keyOf, shortName, whatGoes } from "./names.ts";

const reached = feed<RemovalStep>("disks.removing");

const openFiles = (system: OtherSystem) =>
  run(system.id, async () => {
    const volume = volumeOf(system.files!);
    const path =
      (volume && inner(volume).mountPoints[0]) ?? (await ask<string>("volumes", "mount", { block: system.files }));
    await askToOpen("volumes", "open", { path });
  });

interface GiveBackProps {
  title: string;
  removed: Removed;
  close: () => void;
}

/** Offers Windows the space a system next to it has left. */
function GiveBackDialog({ title, removed, close }: GiveBackProps) {
  const { working, problem, attempt } = createJob("give-back");
  const { block, size } = removed.giveBack!;
  const leave = () => !working() && close();
  const give = () => void attempt(() => ask("systems", "giveBack", { block, size }).then(close));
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
          <Button label={t("disks-make-partition")} disabled={working} onClick={make} />
          <Button primary label={t("disks-remove-give-back")} busy={working} onClick={give} />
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
  const job = createJob(system.id);
  const [step, go] = createSignal<string | null>(null);
  const [growing, grow] = createSignal(false);
  const steps = createMemo(() => [
    ...whatGoes(system),
    ...(growing() ? [{ key: "grow", icon: "expand" as const, label: t("disks-system-step-grow") }] : []),
  ]);
  const at = () => steps().findIndex(({ key }) => key === step());
  const failed = () => !!step() && !job.working();
  const state = (index: number): StepState => {
    if (index < at()) return "done";
    if (index > at()) return "planned";
    return job.working() ? "running" : "failed";
  };
  const before = untrack(reached);
  createEffect(() => {
    const now = reached();
    if (!now || now === before || !untrack(job.working)) return;
    if (now.kind === "grow") grow(true);
    go(keyOf(now));
  });
  const phase = () => (job.working() ? "working" : failed() ? "failed" : "confirm");
  const submit = () =>
    void job.attempt(async () => {
      try {
        const removed = await ask<Removed>("systems", "remove", { id: system.id });
        close();
        follow(system, removed);
      } catch (error) {
        job.explain(cancelled(error) && step() ? t("disks-admin-needed") : reasonFor(error));
      }
    });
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
            {() => !step() && <Button label={t("disks-remove-open")} disabled={job.working} onClick={() => openFiles(system)} />}
            <view class="grow" />
          </>
        )
      }
      {...{ job, submit, close }}
    >
      {() => !step() && <view class="text-body text-muted">{t("disks-remove-deleted-files")}</view>}
      {() => <Steps steps={steps()} state={state} />}
      {() => {
        if (job.working()) return <view class="text-body text-muted">{t("disks-keep-on")}</view>;
        if (step()) return null;
        if (system.bitlocker) return <view class="text-body text-danger">{t("disks-remove-bitlocker")}</view>;
        return system.files && <view class="text-body text-muted">{t("disks-remove-copy-first")}</view>;
      }}
    </Form>
  );
}

export const openRemove = (system: OtherSystem) =>
  openDialog((close) => <RemoveDialog system={system} close={close} />);
