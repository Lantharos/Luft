import { untrack } from "@lantharos/adler";
import { Button, Dialog, type IconName, openDialog, t, ToggleTile } from "@lantharos/kontur";
import type { WindowsChoices, WindowsVolume } from "../../commands.ts";
import { target } from "../../state/destination.ts";
import { setWindowsChoices, windowsChoices, windowsStaying } from "../../state/install.ts";

interface Choice {
  id: keyof WindowsChoices;
  icon: IconName;
  label: string;
  detail?: string;
}

/** What can be changed in the Windows that stays. */
function choicesFor(windows: WindowsVolume[]): Choice[] {
  const paired = windows.reduce((count, { bluetooth }) => count + bluetooth, 0);
  const starts = windows.some(({ fastStartup }) => fastStartup);
  const clock = windows.some(({ universalClock }) => !universalClock);
  return [
    ...(starts
      ? [
          {
            id: "fastStartupOff",
            icon: "power",
            label: t("setup-windows-fast-startup"),
            detail: t("setup-windows-fast-startup-why"),
          } as const,
        ]
      : []),
    ...(clock ? [{ id: "universalClock", icon: "clock", label: t("setup-windows-clock") } as const] : []),
    ...(paired
      ? [
          {
            id: "bluetooth",
            icon: "bluetooth",
            label: t("setup-windows-bluetooth"),
            detail: t("setup-windows-bluetooth-description", { count: paired }),
          } as const,
        ]
      : []),
  ];
}

const open = (choices: Choice[]) =>
  openDialog((close) => (
    <Dialog
      title={t("setup-windows-title")}
      onClose={close}
      actions={<Button primary label={t("setup-done")} onClick={close} />}
    >
      <view class="flex-col gap-2">
        {choices.map(({ id, ...tile }) => (
          <ToggleTile
            {...tile}
            checked={() => !!windowsChoices()[id]}
            onChange={(on) => setWindowsChoices((choices) => ({ ...choices, [id]: on }))}
          />
        ))}
      </view>
    </Dialog>
  ));

/** Opens what can be changed in Windows, when it stays and there’s something to change. */
export function WindowsButton() {
  return () => {
    const staying = target() ? choicesFor(windowsStaying(target()!)) : [];
    return (
      staying.length > 0 && (
        <Button label={t("setup-destination-windows")} onClick={() => open(untrack(() => staying))} />
      )
    );
  };
}
