import { createSignal, createTask } from "@lantharos/adler";
import { Button, Dialog, openDialog, Segmented, SliderTile, t } from "@lantharos/kontur";
import { details, setPriority } from "../commands.ts";
import { decimal } from "../format.ts";
import type { Task } from "./actions.tsx";

const HIGHEST = -20;
const LOWEST = 19;
const LEVELS = [
  [-15, "highest"],
  [-5, "high"],
  [0, "normal"],
  [5, "low"],
  [15, "lowest"],
] as const;

function Priority({ task, nice, onClose }: { task: Task; nice: number; onClose: () => void }) {
  const [value, choose] = createSignal(nice);
  const { run, busy } = createTask(async () => {
    await setPriority(task.target, value());
    onClose();
  });
  return (
    <Dialog
      title={t("barometer-priority-title", { name: task.name })}
      size="medium"
      onClose={onClose}
      actions={
        <>
          <Button label={t("barometer-cancel")} onClick={onClose} />
          <Button
            primary
            label={t("barometer-priority-change")}
            busy={busy}
            disabled={() => value() === nice}
            onClick={() => run()}
          />
        </>
      }
    >
      <view class="flex-col gap-3">
        <Segmented
          label={t("barometer-priority-presets")}
          value={value}
          options={LEVELS.map(([value, name]) => [value, t(`barometer-priority-${name}`)] as const)}
          onChange={choose}
        />
        <SliderTile
          label={t("barometer-priority-niceness")}
          value={value}
          onChange={choose}
          min={HIGHEST}
          max={LOWEST}
          step={1}
          format={(value) => decimal(value, 0)}
        />
      </view>
    </Dialog>
  );
}

export const openPriority = (task: Task, nice: number) =>
  openDialog((close) => <Priority task={task} nice={nice} onClose={close} />);

/** Opens at the priority of an app’s main process. */
export async function openAppPriority(task: Task, main: number | null) {
  const nice = main === null ? 0 : await details(main).then(
    ({ nice }) => nice,
    () => 0,
  );
  openPriority(task, nice);
}
