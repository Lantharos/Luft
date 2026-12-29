import { feed, post } from "@lantharos/adler";
import { Button, colors, Dialog, Spinner, t, formats, percent } from "@luft/porcelain";
import type { Channel, Progress, UpdateKind, Variant } from "../../src/lib/bindings";
import { setDialog } from "../sections/shared";

export const run = (action: UpdateKind | "cancel" | "restart" | "schedule", params: object = {}) =>
  post("settings.updates", { action, ...params });
export const busy = feed<UpdateKind | "restart" | "schedule" | "status" | null>("updates.busy");
const target = feed<Variant | Channel>("updates.target");
const progress = feed<Progress | null>("updates.progress");
const building = () => progress()?.stage === "installing";

export const size = (bytes: number) =>
  new Intl.NumberFormat(formats, {
    style: "unit",
    unit: bytes >= 1e9 ? "gigabyte" : "megabyte",
    maximumFractionDigits: 1,
  }).format(bytes / (bytes >= 1e9 ? 1e9 : 1e6));

export function confirm(title: string, description: string, action: string, perform: () => void) {
  const close = () => setDialog(null);
  setDialog(() => () => (
    <Dialog
      title={title}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button
            primary
            label={t(action)}
            disabled={() => !!busy()}
            onClick={() => {
              close();
              perform();
            }}
          />
        </>
      }
    >
      <view class="text-sm text-muted">{description}</view>
    </Dialog>
  ));
}

export function transferring() {
  const active = busy();
  return active === "download" || active === "channel" || active === "switch";
}

export function description() {
  if (busy() === "firmware") return t("settings-updates-firmware-installing");
  if (busy() === "rollback") return t("settings-updates-rolling-back");
  if (building()) return t("settings-updates-building");
  if (busy() === "channel")
    return t(target() === "stable" ? "settings-updates-moving-stable" : "settings-updates-moving-nightly");
  if (busy() === "switch")
    return t(target() === "nvidia" ? "settings-updates-switching-nvidia" : "settings-updates-switching-standard");
  return t("settings-updates-downloading");
}

export function Stop() {
  return () => !building() && <Button label={t("settings-updates-stop")} onClick={() => run("cancel")} />;
}

export function ProgressBar() {
  return (
    <view class="h-2 bg-recess rounded-full overflow-hidden">
      <view
        class="rounded-full"
        style={() => ({ background: colors.accent, width: `${Math.round(100 * (progress()?.fraction ?? 0))}%` })}
      />
    </view>
  );
}

export function ProgressLine() {
  return (
    <view class="py-3 items-center gap-3">
      <Spinner />
      <view class="text-sm">{description}</view>
      {() =>
        progress()?.fraction != null && (
          <view class="grow flex-col">
            <ProgressBar />
          </view>
        )
      }
    </view>
  );
}

export function SidebarProgress() {
  return () => {
    const action = busy();
    if (!action || action === "status" || action === "schedule") return;
    const fraction = progress()?.fraction;
    return (
      <view class="grow justify-end items-center">
        {fraction == null ? <Spinner /> : <view class="tabular-nums text-[13px] text-muted">{percent(fraction)}</view>}
      </view>
    );
  };
}
