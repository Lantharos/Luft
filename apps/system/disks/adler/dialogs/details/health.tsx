import { createEffect, createMemo, untrack } from "@lantharos/adler";
import { Button, colors, createTooltip, Dialog, FigureTile, Icon, Meter, openDialog, percent, t, Tiles } from "@lantharos/kontur";
import { running, temperature } from "../../format.ts";
import { driveOf } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";
import type { Drive, Health } from "../../state/types.ts";
import { createJob } from "../../state/work.ts";
import { Problem } from "../ask/form.tsx";

const stopped = ["aborted", "interrupted", "ctrl_reset", "ns_removed"];

function lastResult(status: string) {
  if (!status) return t("disks-health-selftest-never");
  if (status === "success") return t("disks-selftest-passed");
  return t(stopped.includes(status) ? "disks-selftest-stopped" : "disks-selftest-problems");
}

function advice({ state, badSectors }: Health) {
  if (state === "good") return null;
  return badSectors > 0 ? t("disks-health-advice-sectors", { count: badSectors }) : t("disks-health-advice-" + state);
}

function Verdict({ health }: { health: Health }) {
  const good = health.state === "good";
  const color = health.state === "failing" ? colors.danger : colors.warning;
  const text = advice(health);
  return (
    <view class="flex-col items-center gap-3 pt-2 pb-3">
      <view
        class="size-16 rounded-full items-center justify-center"
        style={{ round: true, background: good ? colors.accent : colors.control }}
      >
        <Icon name={good ? "check" : "triangle-alert"} size={32} color={good ? colors.accentText : color} />
      </view>
      <view class="flex-col items-center gap-1">
        <view class="text-title font-semibold">{t("disks-health-title", { state: health.state })}</view>
        {text && (
          <view class="text-body text-muted text-center" style={{ maxWidth: 340 }}>
            {text}
          </view>
        )}
      </view>
    </view>
  );
}

function Figures({ health: { temperature: degrees, powerOnHours, badSectors } }: { health: Health }) {
  return (
    <Tiles columns={3} narrowest={130} fill>
      {degrees !== null && <FigureTile label={t("disks-health-temperature")} value={temperature(degrees)} />}
      {powerOnHours !== null && <FigureTile label={t("disks-health-powered-on")} value={running(powerOnHours)} />}
      {badSectors > 0 && <FigureTile label={t("disks-health-sectors")} value={String(badSectors)} />}
    </Tiles>
  );
}

function TestButton({ id, disabled, start }: { id: string; disabled: () => boolean; start: () => void }) {
  const { hover, tooltip } = createTooltip(t(id + ".tooltip"));
  return (
    <view onHover={hover}>
      <Button label={t(id)} disabled={disabled} onClick={start} />
      {tooltip}
    </view>
  );
}

function Selftest({ drive, health }: { drive: Drive; health: () => Health }) {
  const { working, problem, attempt } = createJob(`${drive.id}:test`);
  const testing = createMemo(() => health().selftest.status === "inprogress");
  const done = () => {
    const { remaining } = health().selftest;
    return remaining === null ? null : 1 - remaining / 100;
  };
  const start = (extended: boolean) => void attempt(() => ask("drives", "test", { drive: drive.id, extended }));
  const state = () => {
    if (!testing()) return lastResult(health().selftest.status);
    const share = done();
    return share === null
      ? t("disks-health-selftest-running")
      : t("disks-health-selftest-running-progress", { progress: percent(share) });
  };
  return (
    <>
      <view class="flex-col gap-3 rounded-group bg-raised pl-4 pr-3 py-3">
        <view class="items-center gap-2">
          <view class="grow min-w-0 flex-col gap-0.5">
            <view class="text-body font-medium">{t("disks-health-selftest")}</view>
            <view class="text-caption text-muted truncate">{state}</view>
          </view>
          {() =>
            testing() ? (
              <Button
                label={t("disks-health-stop-test")}
                busy={working}
                onClick={() => void attempt(() => ask("drives", "stopTest", { drive: drive.id }))}
              />
            ) : (
              <>
                <TestButton id="disks-health-quick-test" disabled={working} start={() => start(false)} />
                <TestButton id="disks-health-full-test" disabled={working} start={() => start(true)} />
              </>
            )
          }
        </view>
        {() =>
          testing() &&
          done() !== null && (
            <view class="h-1.5 mr-1">
              <Meter label={t("disks-health-selftest")} fraction={() => done() ?? 0} />
            </view>
          )
        }
      </view>
      <Problem text={problem} />
    </>
  );
}

function HealthDialog({ drive, close }: { drive: Drive; close: () => void }) {
  let last = drive.health!;
  const known = createMemo(() => (last = driveOf(drive.id)?.health ?? last));
  createEffect(() => {
    if (!driveOf(drive.id)?.health) untrack(close);
  });
  return (
    <Dialog title={drive.name} size="medium" onClose={close}>
      {() => <Verdict health={known()} />}
      {() => <Figures health={known()} />}
      <Selftest drive={drive} health={known} />
    </Dialog>
  );
}

export const openHealth = (drive: Drive) => openDialog((close) => <HealthDialog drive={drive} close={close} />);
