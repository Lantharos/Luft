import { createMemo } from "@lantharos/adler";
import { Button, IconButton, Keys, MenuButton, t } from "@lantharos/kontur";
import { machineMenu, powerMenu } from "../actions.ts";
import { agentOf, isOn, isResting } from "../state/machines.ts";
import { alone, inside, leave, open, showsSnapshots, showSnapshots } from "../state/open.ts";
import { attempt } from "../state/request.ts";

/** Which machine is open, and how to get out of it while it has the keyboard. */
export function MachineTitle() {
  const name = createMemo(() => open()?.name);
  const activity = createMemo(() => open()?.activity);
  return (
    <>
      {() => !alone() && <IconButton icon="arrow-left" label={t("terrarium-machines")} onClick={leave} />}
      <view
        class="shrink-0 text-label font-semibold"
        style={() => ({ padding: [0, 0, 0, alone() ? 8 : 4] })}
        accessibility={{ role: "heading" }}
      >
        {name}
      </view>
      {() => activity() && <view class="min-w-0 text-caption font-mono text-muted truncate">{activity()}</view>}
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
  const id = () => open()!.id;
  const agent = createMemo(() => !!open() && agentOf(open()!) !== null);
  const locked = createMemo(() => !agent() && !!open()?.account && open()!.state === "running");
  const made = createMemo(() => !!open() && open()!.state !== "preparing");
  const keeps = createMemo(() => made() && open()!.graphics !== "accelerated");
  const between = createMemo(() => !!open() && !isOn(open()!.state) && !isResting(open()!.state));
  const powerless = createMemo(() => !!open() && powerMenu(open()!).length === 0);
  return (
    <>
      {() => agent() && <Button label={t("terrarium-take-over")} onClick={() => attempt("takeOver", { id: id() })} />}
      {() =>
        locked() && (
          <Button
            label={t("terrarium-type-password")}
            onClick={() => attempt("typePassword", { id: id() })}
          />
        )
      }
      <view class="w-1" />
      {() =>
        keeps() && (
          <IconButton
            icon="camera"
            label={t("terrarium-snapshots-title")}
            selected={showsSnapshots}
            disabled={between}
            onClick={() => showSnapshots(!showsSnapshots())}
          />
        )
      }
      {() =>
        made() && (
          <MenuButton
            icon="power"
            label={t("terrarium-power")}
            groups={() => powerMenu(open()!)}
            disabled={powerless}
          />
        )
      }
      <MenuButton icon="ellipsis" label={t("terrarium-more")} groups={() => machineMenu(open()!)} />
    </>
  );
}
