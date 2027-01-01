import { Button, colors, Dialog, FigureTile, Icon, openDialog, t, Tiles } from "@luft/kontur";
import { running, temperature } from "../format.ts";
import type { Drive } from "../state/types.ts";

function HealthDialog({ drive, close }: { drive: Drive; close: () => void }) {
  const health = drive.health!;
  const good = health.state === "good";
  const color = good ? colors.accent : health.state === "failing" ? colors.danger : colors.warning;
  const { status } = health.selftest;
  const advice = good
    ? null
    : health.badSectors > 0
      ? t("disks-health-advice-sectors", { count: health.badSectors })
      : t(`disks-health-advice-${health.state}`);
  return (
    <Dialog title={drive.name} size="medium" onClose={close}>
      <view class="flex-col items-center gap-3 pt-2 pb-3">
        <view
          class="size-16 rounded-full items-center justify-center"
          style={{ round: true, background: good ? colors.accent : colors.control }}
        >
          <Icon name={good ? "check" : "triangle-alert"} size={32} color={good ? colors.accentText : color} />
        </view>
        <view class="flex-col items-center gap-1">
          <view class="text-title font-semibold">{t("disks-health-title", { state: health.state })}</view>
          {advice && (
            <view class="text-body text-muted text-center" style={{ maxWidth: 340 }}>
              {advice}
            </view>
          )}
        </view>
      </view>
      <Tiles columns={3} narrowest={130} fill>
        {health.temperature !== null && (
          <FigureTile label={t("disks-health-temperature")} value={temperature(health.temperature)} />
        )}
        {health.powerOnHours !== null && (
          <FigureTile label={t("disks-health-powered-on")} value={running(health.powerOnHours)} />
        )}
        {health.badSectors > 0 && (
          <FigureTile label={t("disks-health-sectors")} value={String(health.badSectors)} />
        )}
      </Tiles>
      <view class="items-center gap-2 rounded-group bg-raised pl-4 pr-3 py-3">
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="text-body font-medium">{t("disks-health-selftest")}</view>
          <view class="text-caption text-muted truncate">
            {t(status ? "disks-selftest-passed" : "disks-health-selftest-never")}
          </view>
        </view>
        <Button label={t("disks-health-quick-test")} onClick={() => {}} />
        <Button label={t("disks-health-full-test")} onClick={() => {}} />
      </view>
    </Dialog>
  );
}

export const openHealth = (drive: Drive) => openDialog((close) => <HealthDialog drive={drive} close={close} />);
