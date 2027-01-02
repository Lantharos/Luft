import { createMemo } from "@lantharos/adler";
import { colors, Icon, Spinner, t } from "@lantharos/kontur";
import { openHealth } from "../dialogs/details/health.tsx";
import { DrivePicture } from "../drawings/drive.tsx";
import { driveSummary, jobText } from "../format.ts";
import { DriveMap } from "../map/map.tsx";
import { drive } from "../state/drives.ts";
import { ImageCard } from "./image.tsx";

function Health() {
  const state = createMemo(() => drive()?.health?.state);
  return () => {
    const now = state();
    if (!now) return null;
    const color = { good: colors.accent, warning: colors.warning, failing: colors.danger }[now];
    const title = t("disks-health-title", { state: now });
    return (
      <view
        class="h-8 items-center gap-2 px-2.5 rounded-full"
        style={{ margin: [0, 0, 0, -10], hover: { background: colors.hover }, pressed: { background: colors.selected } }}
        accessibility={{ role: "button", label: title }}
        onClick={() => openHealth(drive()!)}
      >
        <Icon name={now === "good" ? "circle-check" : "triangle-alert"} size={17} color={color} />
        <view class="text-body font-medium">{title}</view>
        <Icon name="chevron-right" size={12} color={colors.muted} />
      </view>
    );
  };
}

/** What’s being done to the whole drive, or how it holds up. */
function State() {
  const working = createMemo(() => !!drive()?.job);
  return () =>
    working() ? (
      <view class="h-8 items-center gap-2.5">
        <Spinner size={15} />
        <view class="text-body text-muted tabular-nums">{() => drive()?.job && jobText(drive()!.job!)}</view>
      </view>
    ) : (
      <Health />
    );
}

export function DrivePage() {
  const kind = createMemo(() => drive()?.kind);
  return (
    <view class="flex-col gap-7">
      <view class="items-center gap-6">
        {() => kind() && <DrivePicture kind={kind()!} />}
        <view class="grow min-w-0 flex-col items-start gap-1">
          <view class="text-title font-semibold truncate">{() => drive() && driveSummary(drive()!)}</view>
          <State />
        </view>
      </view>
      <ImageCard />
      <DriveMap />
    </view>
  );
}
