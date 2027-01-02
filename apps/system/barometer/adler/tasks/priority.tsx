import { createSignal } from "@lantharos/adler";
import { Button, Dialog, notify, openDialog, Segmented, SliderTile, t } from "@lantharos/kontur";
import { decimal } from "../format.ts";
import { request } from "../monitor/request.ts";
import { type Task } from "./actions.tsx";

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
  const [busy, work] = createSignal(false);
  const apply = () => {
    work(true);
    request({ kind: "priority", target: task.target, nice: value() }, ({ error }) => {
      work(false);
      if (error) notify({ title: error });
      else onClose();
    });
  };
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
            onClick={apply}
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
export function openAppPriority(task: Task, main: number | null) {
  if (main === null) return openPriority(task, 0);
  request({ kind: "details", pid: main }, ({ details }) => openPriority(task, details?.nice ?? 0));
}
