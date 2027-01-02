import { createSignal } from "@lantharos/adler";
import { openDialog, t } from "@lantharos/kontur";
import { ask } from "../../state/request.ts";
import type { Drive, InterruptedMove } from "../../state/types.ts";
import { createJob, followMove } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Moving } from "../ask/moving.tsx";

interface FinishProps {
  move: InterruptedMove;
  drive?: Drive;
  close: () => void;
}

function FinishMoveDialog({ move, drive, close }: FinishProps) {
  const job = createJob(move.drive);
  const [moved, follow] = createSignal<ReturnType<typeof followMove>>(() => null);
  const submit = () => {
    const progress = followMove();
    follow(() => progress);
    void job.attempt(() => ask("partitions", "finishMove", { id: move.id }).then(close));
  };
  return (
    <Form
      title={t("disks-finish-move-title", { name: move.label })}
      action={t("disks-finish-move-action")}
      {...{ job, submit, close }}
    >
      {() => {
        const copying = job.working() && moved()();
        if (copying) return <Moving label={t("disks-finish-move-moving")} progress={() => moved()() ?? copying} />;
        return (
          <view class="text-body text-muted">
            {drive
              ? t("disks-finish-move-description", { drive: drive.name })
              : t("disks-finish-move-description-unnamed")}
          </view>
        );
      }}
    </Form>
  );
}

/** Offers to finish moving a partition when it was cut short. */
export const openFinishMove = (move: InterruptedMove, drive?: Drive) =>
  openDialog((close) => <FinishMoveDialog move={move} drive={drive} close={close} />);
