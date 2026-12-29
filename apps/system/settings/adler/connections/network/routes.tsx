import { createSignal, For } from "@lantharos/adler";
import { colors, Button, IconButton, TextField, t } from "@luft/porcelain";
import type { Route } from "../../../src/lib/bindings";
import { row } from "../../controls";

function draft(route: Route) {
  const [destination, setDestination] = createSignal(route.destination);
  const [gateway, setGateway] = createSignal(route.gateway);
  const [priority, setPriority] = createSignal(route.metric?.toString() ?? "");
  const validPriority = () => /^\d*$/.test(priority().trim()) && Number(priority()) <= 0xffffffff;
  return {
    valid: () => !!destination().trim() && validPriority(),
    value: () => ({
      destination: destination().trim(),
      gateway: gateway().trim(),
      metric: priority().trim() ? Number(priority()) : null,
    }),
    render: (remove: () => void) => (
      <view class="flex-col shrink-0 gap-1">
        <view class="items-center gap-2">
          <view class="w-0 grow">
            <TextField label={t("settings-network-route-network")} value={destination} onChange={setDestination} />
          </view>
          <view class="w-0 grow">
            <TextField label={t("settings-network-router")} value={gateway} onChange={setGateway} />
          </view>
          <view class="w-[95px]">
            <TextField label={t("settings-network-route-priority")} value={priority} onChange={setPriority} />
          </view>
          <IconButton icon="x" label={t("settings-network-route-remove")} onClick={remove} />
        </view>
        {() =>
          !validPriority() && (
            <view class="text-sm" style={{ color: colors.accent }}>
              {t("settings-network-error-priority")}
            </view>
          )
        }
      </view>
    ),
  };
}

export function routes(initial: Route[]) {
  const [items, set] = createSignal(initial.map(draft));
  const add = () => set((list) => [...list, draft({ destination: "", gateway: "", metric: null })]);
  return {
    valid: () => items().every((item) => item.valid()),
    value: () => items().map((item) => item.value()),
    render: () => (
      <view class="flex-col gap-2 shrink-0">
        {row(t("settings-network-ip-routes"), <Button label={t("settings-network-ip-add-route")} onClick={add} />)}
        <For each={items} by={(item) => item}>
          {(item) => item().render(() => set((list) => list.filter((entry) => entry !== item())))}
        </For>
      </view>
    ),
  };
}
