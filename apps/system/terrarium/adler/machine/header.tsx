import { Button, IconButton, Keys, MenuButton, t } from "@luft/kontur";
import { machineMenu, powerMenu } from "../actions.ts";
import { change, goHome, inside, open, showsSnapshots, showSnapshots } from "../state.ts";

/** Which machine is open, and how to get out of it while it has the keyboard. */
export function MachineTitle() {
  return (
    <>
      <IconButton icon="arrow-left" label={t("terrarium-machines")} onClick={goHome} />
      <view class="shrink-0 text-label font-semibold pl-1" accessibility={{ role: "heading" }}>
        {() => open()?.name}
      </view>
      {() => open()?.activity && <view class="min-w-0 text-caption font-mono text-muted truncate">{open()!.activity}</view>}
      {() =>
        inside() && (
          <view class="items-center gap-2 pl-2">
            <Keys keys={["Ctrl", "Alt"]} />
            <view class="text-body text-muted">{t("terrarium-release")}</view>
          </view>
        )
      }
    </>
  );
}

export function MachineActions() {
  return () => {
    const machine = open();
    if (!machine) return;
    const { id, agent, account, accelerated, state } = machine;
    return (
      <>
        {agent && <Button label={t("terrarium-take-over")} onClick={() => change(id, { agent: undefined, activity: undefined })} />}
        {!agent && account && state === "running" && <Button label={t("terrarium-type-password")} onClick={() => {}} />}
        <view class="w-1" />
        {!accelerated && (
          <IconButton
            icon="camera"
            label={t("terrarium-snapshots-title")}
            selected={showsSnapshots}
            onClick={() => showSnapshots(!showsSnapshots())}
          />
        )}
        <MenuButton icon="power" label={t("terrarium-power")} groups={() => powerMenu(machine)} />
        <MenuButton icon="ellipsis" label={t("terrarium-more")} groups={() => machineMenu(machine)} />
      </>
    );
  };
}
