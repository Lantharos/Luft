import { createSignal, type Accessor, type Child } from "@lantharos/adler";
import { colors, createContextMenu, Icon } from "@luft/kontur";
import { type CursorShape, Grid } from "./grid.tsx";
import { ink } from "./palette.ts";
import type { Line } from "./sample.ts";

export type Layout =
  | {
      id: string;
      lines: Line[];
      from?: "end";
      command?: { line: Line; took: string };
      over?: () => Child;
      find?: string;
    }
  | { split: "row" | "column"; at: number; first: Layout; second: Layout };

const GAP = 6;

interface PaneProps {
  layout: Layout;
  focused: Accessor<string>;
  focus: (id: string) => void;
  alone: boolean;
}

function menu() {
  return createContextMenu(() => [
    [
      { label: "Copy", icon: "copy", hint: "Ctrl+Shift+C" },
      { label: "Paste", icon: "clipboard-paste", hint: "Ctrl+Shift+V" },
      { label: "Select all", icon: "square-dashed-text", hint: "Ctrl+Shift+A" },
      { label: "Find…", icon: "search", hint: "Ctrl+Shift+F" },
    ],
    [
      { label: "Split right", icon: "sidebar-show-right", hint: "Ctrl+Shift+D" },
      { label: "Split down", icon: "panel-bottom", hint: "Ctrl+Shift+E" },
    ],
    [
      { label: "Clear scrollback", icon: "eraser", hint: "Ctrl+Shift+K" },
      { label: "Close", icon: "x", hint: "Ctrl+Shift+W" },
    ],
  ]);
}

export function Panes({ layout, focused, focus, alone }: PaneProps) {
  if ("split" in layout) {
    const [at, resize] = createSignal(layout.at);
    const [room, measure] = createSignal(1);
    const row = layout.split === "row";
    let from = 0;
    return (
      <view
        class="grow min-w-0 min-h-0"
        style={{ direction: row ? "row" : "column", width: row ? undefined : "100%" }}
        onLayout={(w, h) => measure(row ? w : h)}
      >
        <view
          class="min-w-0 min-h-0 shrink-0"
          style={() => {
            const share = Math.round((room() - GAP) * at());
            return row ? { width: share } : { height: share };
          }}
        >
          <Panes layout={layout.first} focused={focused} focus={focus} alone={false} />
        </view>
        <view
          class="shrink-0"
          style={row ? { width: GAP } : { height: GAP }}
          onDrag={{
            start: () => (from = at()),
            move: (dx, dy) => resize(Math.max(0.1, Math.min(0.9, from + (row ? dx : dy) / (room() - GAP)))),
          }}
        />
        <view class="grow min-w-0 min-h-0" style={row ? { width: 0 } : { height: 0 }}>
          <Panes layout={layout.second} focused={focused} focus={focus} alone={false} />
        </view>
      </view>
    );
  }
  const context = menu();
  const active = () => focused() === layout.id;
  return (
    <view
      class="grow min-w-0 min-h-0 flex-col overflow-hidden"
      style={{ radius: 7, background: colors.surface, boxShadow: { y: 2, blur: 13, color: "#00000018" } }}
      onClick={() => focus(layout.id)}
      onMenu={context.onMenu}
    >
      <view
        class="grow min-h-0 flex-col py-3 overflow-hidden"
        style={() => ({ opacity: alone || active() ? 1 : 0.6, justify: layout.from === "end" ? "end" : "start" })}
      >
        <Grid
          lines={layout.lines}
          size={13.5}
          shape={"block" satisfies CursorShape}
          focused={active}
          marks
          find={layout.find}
        />
      </view>
      {layout.command && (
        <view
          class="absolute top-2 left-2 right-2 h-9 pl-3 pr-3 gap-3 items-center rounded-row bg-popup"
          style={{ boxShadow: { y: 3, blur: 14, color: "#00000030" } }}
        >
          <Icon name="go-up" size={14} color={colors.muted} />
          <view
            class="grow min-w-0 truncate"
            spans={layout.command.line.spans}
            style={{ family: "mono", fontSize: 13.5 }}
          />
          <view class="shrink-0 text-caption tabular-nums" style={{ color: ink.muted }}>
            {layout.command.took}
          </view>
        </view>
      )}
      {layout.over?.()}
      {context.menu}
    </view>
  );
}
