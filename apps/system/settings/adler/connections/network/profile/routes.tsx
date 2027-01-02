import { createSignal, For } from "@lantharos/adler";
import { Button, IconButton, Row, t, TextField } from "@lantharos/kontur";
import type { Route } from "../../../commands";
import { EXAMPLES, isAddress, isNetwork, type Family } from "./addresses";

const HIGHEST = 0xffffffff;

function draft(family: Family, route: Route) {
  const [destination, setDestination] = createSignal(route.destination);
  const [gateway, setGateway] = createSignal(route.gateway);
  const [priority, setPriority] = createSignal(route.metric?.toString() ?? "");
  const metric = () => (priority().trim() ? Number(priority()) : null);
  const { network, router } = EXAMPLES[family];
  const problem = () => {
    const value = metric();
    const [to, through] = [destination().trim(), gateway().trim()];
    if (to && !isNetwork(family, to, false)) return t("settings-network-error-route", { example: network });
    if (through && !isAddress(family, through)) return t("settings-network-error-router", { example: router });
    if (value !== null && !(Number.isInteger(value) && value >= 0 && value <= HIGHEST))
      return t("settings-network-error-priority");
  };
  const cell = (label: string, value: () => string, write: (text: string) => void, width?: number) => (
    <view class="min-w-0 flex-col" style={width ? { width } : { width: 0, grow: 1 }}>
      <TextField label={label} value={value} onChange={write} />
    </view>
  );
  return {
    valid: () => !!destination().trim() && !problem(),
    value: () => ({ destination: destination().trim(), gateway: gateway().trim(), metric: metric() }),
    render: (remove: () => void) => (
      <view class="flex-col shrink-0 gap-1 px-3 py-1.5">
        <view class="items-center gap-2">
          {cell(t("settings-network-route-network"), destination, setDestination)}
          {cell(t("settings-network-router"), gateway, setGateway)}
          {cell(t("settings-network-route-priority"), priority, setPriority, 100)}
          <IconButton icon="x" label={t("settings-network-route-remove")} onClick={remove} />
        </view>
        {() => problem() && <view class="text-caption text-danger pl-4">{problem()}</view>}
      </view>
    ),
  };
}

export function routes(family: Family, initial: Route[]) {
  const [items, set] = createSignal(initial.map((route) => draft(family, route)));
  const add = () => set((list) => [...list, draft(family, { destination: "", gateway: "", metric: null })]);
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
