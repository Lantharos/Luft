import { createMemo, motion } from "@lantharos/adler";
import { createContextMenu, MenuButton, showMessage, squeeze, t } from "@lantharos/kontur";
import { machineMenu, restMenu } from "../actions.ts";
import type { Machine } from "../commands.ts";
import { askDelete, askRename } from "../dialogs/ask.tsx";
import { machineOf } from "../state/machines.ts";
import { enterMachine } from "../state/open.ts";
import { ScreenPicture } from "./picture.tsx";

const SHAPE = 10 / 16;
export const screenId = (id: string) => (motion() === "full" ? "terrarium-screen-" + id : undefined);

function status({ state, preparing, problem }: Machine) {
  if (problem) return "";
  if (preparing) {
    const { step, fraction } = preparing;
    return t(`terrarium-step-${step}`, { percent: fraction === null ? "none" : Math.round(fraction * 100) });
  }
  return state === "running" ? "" : t(`terrarium-state-${state}`);
}

export function MachineTile({ id, width }: { id: string; width: () => number }) {
  let known = machineOf(id)!;
  const machine = () => (known = machineOf(id) ?? known);
  const name = createMemo(() => machine().name);
  const said = createMemo(() => status(machine()));
  const activity = createMemo(() => machine().activity);
  const problem = createMemo(() => machine().problem);
  const groups = () => [...restMenu(machine()), ...machineMenu(machine())];
  const { onMenu, menu } = createContextMenu(groups);
  return (
    <view class="flex-col shrink-0" style={() => ({ width: width() })}>
      <view
        class="overflow-hidden rounded-group"
        style={() => ({ height: width() * SHAPE, layoutId: screenId(id), pressed: squeeze() })}
        accessibility={() => ({ role: "button", label: name(), value: said() })}
        onClick={() => enterMachine(machine())}
        onFocusKey={({ key }) => {
          if (key === "F2") askRename(machine());
          else if (key === "Delete") askDelete(machine());
          else return false;
          return true;
        }}
        onMenu={onMenu}
      >
        <ScreenPicture id={id} />
        {menu}
      </view>
      <view class="items-center gap-2 pl-1" style={{ height: 33, margin: [6, 0, 0, 0] }}>
        <view class="shrink-0 text-label font-medium truncate" style={() => ({ maxWidth: width() - 48 })}>
          {name}
        </view>
        <view class="grow min-w-0 text-body text-muted truncate">{said}</view>
        <MenuButton icon="ellipsis" label={t("terrarium-more")} toolbar groups={groups} />
      </view>
      {() => activity() && <view class="text-caption font-mono text-muted truncate px-1">{activity()}</view>}
      {() =>
        problem() && (
          <view
            class="text-body text-danger truncate px-1"
            accessibility={{ role: "button", label: t("terrarium-state-problem") }}
            onClick={() => showMessage(t("terrarium-state-problem"), problem()!)}
          >
            {t("terrarium-state-problem")}
          </view>
        )
      }
    </view>
  );
}
