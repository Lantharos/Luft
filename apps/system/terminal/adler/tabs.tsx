import { createMemo, createSignal, For, motion, untrack, type Accessor } from "@lantharos/adler";
import { colors, Icon, IconButton, Ring, Spinner, t } from "@luft/kontur";
import { status } from "./sessions.ts";
import { closeTab } from "./workspace/actions.tsx";
import { current, directory, moveTab, openTab, selectTab, system, tabs, type Tab } from "./workspace/workspace.ts";
import { panesOf } from "./workspace/layout.ts";

const WIDEST = 210;

function titleOf(tab: Tab) {
  const id = tab.pane();
  const title = status(id, "title")();
  if (title) return title;
  const folder = directory(id);
  if (!folder || folder === system().home) return t("terminal-tab-untitled");
  return folder.split("/").at(-1) || "/";
}

/** What goes on in a tab: how far its work is, or that it needs a look. */
function Mark({ tab, title }: { tab: Tab; title: Accessor<string> }) {
  const alert = createMemo(() => {
    const alerts = panesOf(tab.layout()).map((id) => status(id, "alert")());
    return alerts.find((alert) => alert === "failed") ?? alerts.find(Boolean);
  });
  const progress = () => status(tab.pane(), "progress")();
  const busy = createMemo(() => {
    const share = progress();
    return share === null || share === undefined ? "no" : share < 0 ? "somehow" : "known";
  });
  const running = createMemo(() => status(tab.pane(), "running")());
  return () => {
    if (alert())
      return (
        <view class="size-[15px] shrink-0 items-center justify-center">
          <view
            class="size-[7px] rounded-full"
            style={{ background: alert() === "failed" ? colors.danger : colors.accent }}
          />
        </view>
      );
    if (busy() === "known") return <Ring label={untrack(title)} size={15} fraction={() => progress() ?? 0} />;
    if (busy() === "somehow") return <Spinner size={14} />;
    return running() ? (
      <Icon name="terminal" size={15} color={colors.accent} />
    ) : (
      <Icon name="folder" size={15} color={colors.muted} />
    );
  };
}

function TabButton({ tab }: { tab: Tab }) {
  const title = createMemo(() => titleOf(tab));
  const selected = () => tab === current();
  const several = () => tabs().length > 1;
  const [width, measure] = createSignal(1);
  let moved = 0;
  return (
    <view
      class="group h-[32px] min-w-0 gap-2 pl-3 pr-1.5 rounded-row items-center"
      style={() => ({
        ...(several() ? { width: 0, grow: 1, maxWidth: WIDEST } : { maxWidth: 2 * WIDEST }),
        hover: selected() ? undefined : { background: colors.hover },
      })}
      onLayout={(width) => measure(width)}
      onClick={() => selectTab(tab)}
      onMiddleClick={() => closeTab(tab)}
      onDrag={{
        start: () => (moved = 0),
        move: (dx) => {
          const steps = Math.round(dx / (width() + 4)) - moved;
          const at = tabs().indexOf(tab);
          const to = Math.min(tabs().length - 1, Math.max(0, at + steps));
          if (to === at) return;
          moved += to - at;
          moveTab(tab, to);
        },
      }}
      accessibility={() => ({ role: "button", label: title(), checked: selected() })}
    >
      {() =>
        several() &&
        selected() && (
          <view
            class="absolute inset-0 rounded-row bg-surface"
            style={{ layoutId: motion() === "full" ? "terminal-tab" : undefined }}
          />
        )
      }
      <Mark tab={tab} title={title} />
      <view
        class="grow min-w-0 text-body truncate"
        style={() => ({ color: selected() ? colors.text : colors.muted, fontWeight: selected() ? 600 : 500 })}
      >
        {title}
      </view>
      {() =>
        several() && (
          <view
            class="size-5 shrink-0 rounded-full items-center justify-center hover:bg-selected"
            style={() => ({ opacity: selected() ? 1 : 0, groupHover: { opacity: 1 } })}
            focusable={false}
            accessibility={{ role: "button", label: t("terminal-tab-close") }}
            onClick={() => closeTab(tab)}
          >
            <Icon name="x" size={13} color={colors.muted} />
          </view>
        )
      }
    </view>
  );
}

export function Tabs() {
  return (
    <view class="grow min-w-0 items-center gap-1">
      <For each={tabs} by={({ key }) => key}>
        {(tab) => <TabButton tab={untrack(tab)} />}
      </For>
      <IconButton icon="plus" size={16} label={t("terminal-tab-new")} onClick={() => openTab()} />
    </view>
  );
}
