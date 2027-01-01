import { motion } from "@lantharos/adler";
import { createContextMenu, MenuButton, squeeze, t } from "@luft/kontur";
import { machineMenu, restMenu } from "../actions.ts";
import { enterMachine } from "../state.ts";
import type { Machine } from "../types.ts";
import { ScreenPicture } from "./picture.tsx";

const SHAPE = 10 / 16;
export const screenId = (id: string) => (motion() === "full" ? "terrarium-screen-" + id : undefined);

function status({ state, preparing }: Machine) {
  if (state === "running") return "";
  return state === "preparing"
    ? t("terrarium-step-installing", { percent: Math.round((preparing ?? 0) * 100) })
    : t("terrarium-state-" + state);
}

export function MachineTile({ machine, width }: { machine: Machine; width: number }) {
  const { id, name, activity } = machine;
  const groups = () => [...restMenu(machine), ...machineMenu(machine)];
  const { onMenu, menu } = createContextMenu(groups);
  return (
    <view class="flex-col shrink-0" style={{ width }}>
      <view
        class="overflow-hidden rounded-group"
        style={{ height: width * SHAPE, layoutId: screenId(id), pressed: squeeze() }}
        accessibility={{ role: "button", label: name }}
        onClick={() => enterMachine(machine)}
        onMenu={onMenu}
      >
        <ScreenPicture machine={machine} />
        {menu}
      </view>
      <view class="items-center gap-2 pl-1" style={{ height: 33, margin: [6, 0, 0, 0] }}>
        <view class="shrink-0 text-label font-medium">{name}</view>
        <view class="grow min-w-0 text-body text-muted truncate">{status(machine)}</view>
        <MenuButton icon="ellipsis" label={t("terrarium-more")} toolbar groups={groups} />
      </view>
      {activity && <view class="text-caption font-mono text-muted truncate px-1">{activity}</view>}
    </view>
  );
}
