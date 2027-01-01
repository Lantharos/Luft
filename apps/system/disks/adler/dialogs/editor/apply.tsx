import { createSignal, untrack } from "@lantharos/adler";
import { openDialog, percent, t } from "@luft/kontur";
import { carryOut } from "../../editor/apply.ts";
import type { Step } from "../../editor/model.ts";
import { described, forget, steps } from "../../editor/plan.ts";
import { drive, edit } from "../../state/drives.ts";
import { cancelled, reasonFor } from "../../state/request.ts";
import { createJob, followMove } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Steps, type StepState } from "../ask/steps.tsx";

const icons: Record<Step["kind"], string> = {
  create: "plus",
  delete: "trash-2",
  place: "move-horizontal",
  format: "eraser",
  change: "pencil",
};

/** Shows the plan before it’s carried out, and then how far it is. */
function ApplyDialog({ close }: { close: () => void }) {
  const { block } = untrack(drive)!;
  const changes = untrack(described);
  const kinds = untrack(steps).map(({ kind }) => kind);
  const lines = changes.map(({ sentence, loss }, index) => ({ icon: icons[kinds[index]!], label: sentence, loss }));
  const job = createJob(block);
  const [at, reach] = createSignal(-1);
  const [moved, follow] = createSignal<ReturnType<typeof followMove>>(() => null);
  const failed = () => at() >= 0 && !job.working();
  const state = (index: number): StepState => {
    if (index < at()) return "done";
    if (index > at()) return "planned";
    return job.working() ? "running" : "failed";
  };
  const progress = () => {
    const now = moved()();
    return now && percent(now.copied / now.total);
  };
  const submit = () =>
    void job.attempt(async () => {
      try {
        await carryOut((index) => {
          reach(index);
          const next = followMove();
          follow(() => next);
        });
        edit(false);
        close();
      } catch (error) {
        if (cancelled(error) && at() === 0) return reach(-1);
        forget();
        job.explain(cancelled(error) ? t("disks-admin-needed") : reasonFor(error));
      }
    });
  const title = () => {
    if (job.working()) return t("disks-editor-outcome", { state: "running" });
    return failed()
      ? t("disks-editor-outcome", { state: "failed" })
      : t("disks-apply-changes", { count: changes.length });
  };
  const last = () => {
    if (job.working()) return t("disks-keep-on");
    if (changes.some(({ moves }) => moves)) return t("disks-apply-final-moves");
    return t(changes.some(({ unmounts }) => unmounts) ? "disks-apply-final-unmounts" : "disks-apply-final");
  };
  return (
    <Form
      size="medium"
      action={t("disks-editor-apply")}
      destructive={changes.some(({ loss }) => loss)}
      over={failed}
      {...{ title, job, submit, close }}
    >
      <Steps steps={lines} state={state} progress={progress} />
      {() =>
        !failed() && (
          <view class="text-body text-muted">{last()}</view>
        )
      }
    </Form>
  );
}

export const openApply = () => openDialog((close) => <ApplyDialog close={close} />);
