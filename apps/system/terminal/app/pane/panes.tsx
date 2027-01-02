import { createSignal, cursor, For, untrack } from "@lantharos/adler";
import { current, moveDivider, placed, setRoom } from "../workspace/workspace.ts";
import type { Box, Divider } from "../workspace/layout.ts";
import { Terminal } from "./terminal.tsx";

const at = ({ x, y, width, height }: Box) => ({
  inset: [y, null, null, x] as [number, null, null, number],
  width,
  height,
});

function Handle({ divider }: { divider: () => Divider }) {
  const { key, split } = untrack(divider);
  const row = split === "row";
  const [held, hold] = createSignal(false);
  let from = 0;
  let last = 0;
  return (
    <view
      class="absolute"
      style={() => at(divider().box)}
      onHover={(over) => (over || !held()) && cursor(over ? (row ? "e-resize" : "s-resize") : "default")}
      onClick={() => {
        const now = Date.now();
        if (now - last < 400) moveDivider(key, 0.5);
        last = now;
      }}
      onDrag={{
        start: () => {
          from = divider().at;
          hold(true);
        },
        move: (dx, dy) => moveDivider(key, from + (row ? dx : dy) / divider().room),
        end: () => {
          hold(false);
          cursor("default");
        },
      }}
    />
  );
}

export function Panes() {
  return (
    <view class="grow min-w-0 min-h-0" onLayout={(width, height) => setRoom({ x: 0, y: 0, width, height })}>
      <For each={() => placed().panes.filter(({ box }) => box.width > 0 && box.height > 0)} by={({ id }) => id}>
        {(pane) => {
          const { id } = untrack(pane);
          return (
            <view class="absolute" style={() => at(pane().box)}>
              <Terminal id={id} active={() => current()?.pane() === id} alone={() => placed().panes.length === 1} />
            </view>
          );
        }}
      </For>
      <For each={() => placed().dividers} by={({ key }) => key}>
        {(divider) => <Handle divider={divider} />}
      </For>
    </view>
  );
}
