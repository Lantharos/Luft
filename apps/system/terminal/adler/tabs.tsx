import { createMemo, createSignal, For, motion, untrack, type Accessor } from "@lantharos/adler";
import { colors, Icon, IconButton, Ring, Scroll, Spinner, t, WindowDragRegion } from "@lantharos/kontur";
import { system } from "./commands.ts";
import { status } from "./sessions.ts";
import { closeTab } from "./workspace/actions.tsx";
import { current, directory, moveTab, openTab, selectTab, tabs, type Tab } from "./workspace/workspace.ts";
import { panesOf } from "./workspace/layout.ts";

const GAP = 4;
const WIDEST = 210;
/** The narrowest tab with room for its mark, its name and its close button. */
const ROOMY = 110;
const ASIDE = 210;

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

function TabButton({ tab, aside }: { tab: Tab; aside?: boolean }) {
  const title = createMemo(() => titleOf(tab));
  const selected = () => tab === current();
  const several = () => aside || tabs().length > 1;
  const [length, measure] = createSignal(ROOMY);
  const tight = createMemo(() => !aside && several() && length() < ROOMY);
  let moved = 0;
  return (
    <view
      class="group min-w-0 shrink-0 gap-2 pl-3 pr-1.5 rounded-row items-center"
      style={() => ({
        height: aside ? 36 : 32,
        ...(aside ? {} : several() ? { width: 0, grow: 1, maxWidth: WIDEST } : { maxWidth: 2 * WIDEST }),
        hover: selected() ? undefined : { background: colors.hover },
      })}
      onLayout={(width, height) => measure(aside ? height : width)}
      onClick={() => selectTab(tab)}
      onMiddleClick={() => closeTab(tab)}
      onDrag={{
        start: () => (moved = 0),
        move: (dx, dy) => {
          const steps = Math.round((aside ? dy : dx) / (length() + GAP)) - moved;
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
            class="absolute inset-0 rounded-row"
            style={{
              background: aside ? colors.selected : colors.surface,
              layoutId: motion() === "full" ? "terminal-tab" : undefined,
            }}
          />
        )
      }
      {() => !(tight() && selected()) && <Mark tab={tab} title={title} />}
      <view
        class="grow min-w-0 text-body truncate"
        style={() => ({ color: selected() ? colors.text : colors.muted, fontWeight: selected() ? 600 : 500 })}
      >
        {title}
      </view>
      {() =>
        several() &&
        (selected() || !tight()) && (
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

function NewTab() {
  return <IconButton icon="plus" size={16} label={t("terminal-tab-new")} onClick={() => openTab()} />;
}

export function Tabs() {
  return (
    <view class="grow min-w-0 items-center" style={{ gap: GAP }}>
      <For each={tabs} by={({ key }) => key}>
        {(tab) => <TabButton tab={untrack(tab)} />}
      </For>
      <NewTab />
    </view>
  );
}

/** The tabs under each other, beside the terminals. */
export function TabList() {
  return (
    <view class="shrink-0 flex-col pl-2" style={{ width: ASIDE }}>
      <view class="shrink-0 items-center justify-end h-12 pr-1">
        <WindowDragRegion />
        <NewTab />
      </view>
      <Scroll fill aside>
        <WindowDragRegion />
        <view class="flex-col grow shrink-0 pb-2 pr-2" style={{ gap: GAP }}>
          <For each={tabs} by={({ key }) => key}>
            {(tab) => <TabButton tab={untrack(tab)} aside />}
          </For>
        </view>
      </Scroll>
    </view>
  );
}
