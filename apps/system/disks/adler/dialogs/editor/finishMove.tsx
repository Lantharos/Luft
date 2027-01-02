import { createSignal } from "@lantharos/adler";
import { openDialog, t } from "@lantharos/kontur";
import { finishMove, type Drive, type InterruptedMove, type MoveProgress } from "../../commands.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Moving } from "../ask/moving.tsx";

interface FinishProps {
  move: InterruptedMove;
  drive?: Drive;
  close: () => void;
}

function FinishMoveDialog({ move, drive, close }: FinishProps) {
  const [moved, follow] = createSignal<MoveProgress | null>(null);
  const job = createJob(move.drive, async () => {
    follow(null);
    if (await finishMove(move.id, follow)) close();
  });
  return (
    <Form
      title={t("disks-finish-move-title", { name: move.label })}
      action={t("disks-finish-move-action")}
      submit={job.run}
      {...{ job, close }}
    >
      <Moving label={t("disks-finish-move-moving")} progress={() => (job.busy() ? moved() : null)}>
        {drive
          ? t("disks-finish-move-description", { drive: drive.name })
          : t("disks-finish-move-description-unnamed")}
      </Moving>
    </Form>
  );
}

/** Offers to finish moving a partition when it was cut short. */
export const openFinishMove = (move: InterruptedMove, drive?: Drive) =>
  openDialog((close) => <FinishMoveDialog move={move} drive={drive} close={close} />);
