import { Button, bytes, Dialog, Icon, type IconName, openDialog, t, Tiles } from "@lantharos/kontur";
import type { Drive, WindowsVolume } from "../../commands.ts";
import { missing, stuck } from "../../state/destination.ts";
import { Windows } from "./pieces.tsx";

type Why = NonNullable<WindowsVolume["blocked"]>;

const ICONS: Record<Why, IconName> = { bitlocker: "lock-open", hibernated: "power", dirty: "rotate-cw", full: "trash" };

/** What to do in Windows so that it can make room, one thing after the other. */
const explain = (why: Why, drive: Drive) =>
  openDialog((close) => {
    const steps = [
      ["windows", t("setup-stuck-start-windows")],
      [
        ICONS[why],
        why === "full"
          ? t("setup-stuck-full-do", { size: bytes(missing(drive)) })
          : t(`setup-stuck-${why}-do`),
      ],
      ["refresh-cw", t("setup-stuck-start-luft")],
    ] as const;
    return (
      <Dialog
        title={t(`setup-stuck-${why}`)}
        size="medium"
        onClose={close}
        actions={<Button primary label={t("setup-done")} onClick={close} />}
      >
        <Tiles columns={3} narrowest={130}>
          {steps.map(([icon, label]) => (
            <view class="grow flex-col justify-between gap-5 p-4 rounded-group bg-raised" style={{ minHeight: 138 }}>
              <Icon name={icon} size={26} />
              <view class="text-body font-medium">{label}</view>
            </view>
          ))}
        </Tiles>
        {why === "bitlocker" && <view class="text-body text-muted">{t("setup-stuck-bitlocker-or")}</view>}
      </Dialog>
    );
  });

/** Windows as it is, which can’t make room, and why. */
export function Stuck({ drive }: { drive: Drive }) {
  const { windows } = drive;
  const why = stuck(drive)!;
  return (
    <Windows windows={windows!} size={() => windows!.size}>
      <view class="text-body text-danger">{t(`setup-stuck-${why}`)}</view>
      <Button label={t("setup-stuck-help")} onClick={() => explain(why, drive)} />
    </Windows>
  );
}
