import { createSignal, untrack } from "@lantharos/adler";
import { openDialog, percent, t, type IconName } from "@lantharos/kontur";
import { carryOut } from "../../editor/apply.ts";
import type { Step } from "../../editor/model.ts";
import { described, forget, resealed, steps } from "../../editor/plan.ts";
import { drive, edit } from "../../state/drives.ts";
import { ask, cancelled, reasonFor } from "../../state/request.ts";
import { createJob, followMove } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Steps, type StepState } from "../ask/steps.tsx";
import { createOpenings } from "./openings.tsx";

const icons: Record<Step["kind"], IconName> = {
  create: "plus",
  delete: "trash-2",
  place: "move-horizontal",
  format: "eraser",
  change: "pencil",
};

const copies = (step: Step | undefined) => step?.kind === "create" && !!step.source;
const iconOf = (step: Step) => (copies(step) ? "copy" : icons[step.kind]);

/** Shows the plan before it’s carried out, and then how far it is. */
function ApplyDialog({ close }: { close: () => void }) {
  const { block } = untrack(drive)!;
  const changes = untrack(described);
  const planned = untrack(steps);
  const lines = changes.map(({ sentence, loss }, index) => ({ icon: iconOf(planned[index]!), label: sentence, loss }));
  const job = createJob(block);
  const [at, reach] = createSignal(-1);
  const [moved, follow] = createSignal<ReturnType<typeof followMove>>(() => null);
  const [failed, fail] = createSignal(false);
  const state = (index: number): StepState => {
    if (index < at()) return "done";
    if (index > at()) return "planned";
    return failed() ? "failed" : "running";
  };
  const progress = () => {
    const now = moved()();
    return now && percent(now.copied / now.total);
  };
  const submit = () => {
    if (!openings.ready()) return;
    void job.attempt(async () => {
      try {
        const wrong = await carryOut(openings.given(), (index) => {
          reach(index);
          const next = followMove();
          follow(() => next);
        });
        if (wrong) return openings.refuse(wrong);
        edit(false);
        close();
      } catch (error) {
        if (at() < 0) return job.explain(reasonFor(error));
        if (cancelled(error) && at() === 0) return reach(-1);
        if (cancelled(error) && copies(planned[at()])) {
          edit(false);
          return close();
        }
        forget();
        fail(true);
        job.explain(cancelled(error) ? t("disks-admin-needed") : reasonFor(error));
      }
    });
  };
  const openings = createOpenings(untrack(resealed), submit);
  const title = () => {
    if (job.working()) return t("disks-editor-outcome", { state: "running" });
    return failed()
      ? t("disks-editor-outcome", { state: "failed" })
      : t("disks-apply-changes", { count: changes.length });
  };
  const last = () => {
    if (job.working()) return t("disks-keep-on");
    if (planned.every(copies)) return t("disks-apply-final-copies");
    if (changes.some(({ moves }) => moves)) return t("disks-apply-final-moves");
    return t(changes.some(({ unmounts }) => unmounts) ? "disks-apply-final-unmounts" : "disks-apply-final");
  };
  return (
    <Form
      size="medium"
      action={t("disks-editor-apply")}
      destructive={changes.some(({ loss }) => loss)}
      over={failed}
      ready={openings.ready}
      stop={() => (copies(planned[at()]) ? () => void ask("partitions", "stopCopy") : null)}
      {...{ title, job, submit, close }}
    >
      <Steps steps={lines} state={state} progress={progress} />
      {() => at() < 0 && openings.fields()}
      {() =>
        !failed() && (
          <view class="text-body text-muted">{last()}</view>
        )
      }
    </Form>
  );
}

export const openApply = () => openDialog((close) => <ApplyDialog close={close} />);
