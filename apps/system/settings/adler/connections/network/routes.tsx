import { createSignal, For } from "@lantharos/adler";
import { Button, IconButton, Row, t, TextField } from "@luft/kontur";
import type { Route } from "../../shared/types";

const HIGHEST = 0xffffffff;

function draft(route: Route) {
  const [destination, setDestination] = createSignal(route.destination);
  const [gateway, setGateway] = createSignal(route.gateway);
  const [priority, setPriority] = createSignal(route.metric?.toString() ?? "");
  const metric = () => (priority().trim() ? Number(priority()) : null);
  const problem = () => {
    const value = metric();
    return value !== null && !(Number.isInteger(value) && value >= 0 && value <= HIGHEST);
  };
  const cell = (id: string, value: () => string, write: (text: string) => void, width?: number) => (
    <view class="min-w-0 flex-col" style={width ? { width } : { width: 0, grow: 1 }}>
      <TextField label={t(id)} value={value} onChange={write} />
    </view>
  );
  return {
    valid: () => !!destination().trim() && !problem(),
    value: () => ({ destination: destination().trim(), gateway: gateway().trim(), metric: metric() }),
    render: (remove: () => void) => (
      <view class="flex-col shrink-0 gap-1 px-3 py-1.5">
        <view class="items-center gap-2">
          {cell("settings-network-route-network", destination, setDestination)}
          {cell("settings-network-router", gateway, setGateway)}
          {cell("settings-network-route-priority", priority, setPriority, 100)}
          <IconButton icon="x" label={t("settings-network-route-remove")} onClick={remove} />
        </view>
        {() => problem() && <view class="text-caption text-danger pl-4">{t("settings-network-error-priority")}</view>}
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
    rows: () => (
      <>
        <Row label={t("settings-network-ip-routes")}>
          <Button icon="plus" label={t("settings-network-ip-add-route")} onClick={add} />
        </Row>
        <For each={items} by={(item) => item}>
          {(item) => item().render(() => set((list) => list.filter((entry) => entry !== item())))}
        </For>
      </>
    ),
  };
}
