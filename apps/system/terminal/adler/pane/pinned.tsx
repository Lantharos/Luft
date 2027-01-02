import { createEffect, createSignal, every, onCleanup, type Accessor } from "@lantharos/adler";
import { colors, Icon, duration } from "@lantharos/kontur";
import { scrollToCommand } from "../commands.ts";
import { status } from "../sessions.ts";

const EDGE = 6;
const LEAST_TIME = 1000;

/** The command whose output is in sight while the command itself isn’t, over the first row of it. */
export function Pinned({ id, end }: { id: number; end: Accessor<number> }) {
  const command = status(id, "pinned");
  const [now, tick] = createSignal(Date.now());
  createEffect(() => {
    const { took } = command() ?? { took: 0 };
    if (took !== null) return;
    tick(Date.now());
    onCleanup(every(1000, () => tick(Date.now())));
  });
  return () => {
    const { text, started, took } = command() ?? {};
    return (
      text && (
        <view
          class="absolute px-3 gap-3 items-center rounded-row bg-popup"
          style={{
            inset: [EDGE, EDGE, null, EDGE],
            height: end() - EDGE,
            boxShadow: { y: 3, blur: 14, color: "#00000030" },
            hover: { background: colors.pressed },
          }}
          accessibility={{ role: "button", label: text }}
          focusable={false}
          onPointer={({ action, button }) => {
            if (action === "press" && button === "left") void scrollToCommand(id, false);
          }}
        >
          <Icon name="go-up" size={14} color={colors.muted} />
          <view class="grow min-w-0 truncate text-text" style={{ family: "mono", fontSize: 13 }}>
            {text.split("\n", 1)[0]}
          </view>
          <view class="shrink-0 text-caption text-muted tabular-nums">
            {() => {
              const time = took ?? now() - started!;
              return time >= LEAST_TIME && duration(time / 1000);
            }}
          </view>
        </view>
      )
    );
  };
}
