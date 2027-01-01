import { colors, Icon, t } from "@luft/kontur";
import { openHealth } from "../dialogs/health.tsx";
import { DrivePicture } from "../drawings/drive.tsx";
import { driveSummary } from "../format.ts";
import { DriveMap } from "../map/map.tsx";
import { drive } from "../state/drives.ts";
import type { Drive } from "../state/types.ts";

function Health({ drive }: { drive: Drive }) {
  const { state } = drive.health!;
  const color = { good: colors.accent, warning: colors.warning, failing: colors.danger }[state];
  const title = t("disks-health-title", { state });
  return (
    <view
      class="h-8 items-center gap-2 px-2.5 rounded-full"
      style={{ margin: [0, 0, 0, -10], hover: { background: colors.hover }, pressed: { background: colors.selected } }}
      accessibility={{ role: "button", label: title }}
      onClick={() => openHealth(drive)}
    >
      <Icon name={state === "good" ? "circle-check" : "triangle-alert"} size={17} color={color} />
      <view class="text-body font-medium">{title}</view>
      <Icon name="chevron-right" size={12} color={colors.muted} />
    </view>
  );
}

export function DrivePage() {
  return () => {
    const shown = drive();
    return (
      shown && (
        <view class="flex-col gap-7">
          <view class="items-center gap-6">
            <DrivePicture kind={shown.kind} />
            <view class="grow min-w-0 flex-col items-start gap-1">
              <view class="text-title font-semibold truncate">{driveSummary(shown)}</view>
              {shown.health && <Health drive={shown} />}
            </view>
          </view>
          <DriveMap />
        </view>
      )
    );
  };
}
