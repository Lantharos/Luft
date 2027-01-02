import { copyText, createMemo, createSignal, For, motion, untrack } from "@lantharos/adler";
import { colors, createContextMenu, Icon, IconButton, t } from "@lantharos/kontur";
import { showInFolder } from "../commands.ts";
import { folder, reveal } from "../folder/tree.ts";
import { iconOf, titleOf } from "../names.ts";
import { change } from "../settings.ts";
import { close } from "./saving.tsx";
import { current, isChanged, newTab, select, setTabs, tabs, type Tab } from "./tabs.ts";

const GAP = 4;
const WIDEST = 210;
/** The narrowest tab with room for a symbol beside its name. */
const ROOMY = 116;

function TabButton({ tab }: { tab: Tab }) {
  const title = () => (tab.open ? titleOf(tab.open.file()) : t("draft-tab-new"));
  const selected = () => tab === current();
  const changed = createMemo(() => isChanged(tab));
  const [width, measure] = createSignal(WIDEST);
  let moved = 0;
  const { onMenu, menu } = createContextMenu(() => {
    const path = tab.open?.file().path;
    return [
      [
        { label: t("draft-menu-close"), icon: "x", onClick: () => close([tab]) },
        {
          label: t("draft-menu-close-others"),
          disabled: tabs().length < 2,
          onClick: () => close(tabs().filter((other) => other !== tab)),
        },
      ],
      path
        ? [
            !!folder() && {
              label: t("draft-command-reveal"),
              icon: "list-tree",
              onClick: () => {
                change({ files: true });
                void reveal(path);
              },
            },
            { label: t("draft-command-show-in-rover"), icon: "folder", onClick: () => void showInFolder(path) },
            { label: t("draft-command-copy-path"), icon: "copy", onClick: () => copyText(path) },
          ]
        : [],
    ];
  });
  return (
    <view
      class="group min-w-0 shrink-0 h-8 gap-2 pl-3 pr-1.5 rounded-row items-center"
      style={() => ({
        width: 0,
        grow: 1,
        maxWidth: WIDEST,
        hover: selected() ? undefined : { background: colors.hover },
      })}
      onLayout={measure}
      onClick={() => select(tab)}
      onMenu={onMenu}
      onMiddleClick={() => close([tab])}
      onDrag={{
        start: () => (moved = 0),
        move: (dx) => {
          const order = tabs();
          const at = order.indexOf(tab);
          const to = Math.min(order.length - 1, Math.max(0, at + Math.round(dx / (width() + GAP)) - moved));
          if (to === at) return;
          moved += to - at;
          setTabs(order.toSpliced(at, 1).toSpliced(to, 0, tab));
        },
      }}
      accessibility={() => ({ role: "button", label: title(), checked: selected() })}
    >
      {() =>
        selected() && (
          <view
            class="absolute inset-0 rounded-row"
            style={{ background: colors.surface, layoutId: motion() === "full" ? "draft-tab" : undefined }}
          />
        )
      }
      {() =>
        width() >= ROOMY && (
          <Icon
            name={tab.open ? iconOf(title()) : "plus"}
            size={15}
            color={() => (selected() ? colors.text : colors.muted)}
          />
        )
      }
      <view
        class="grow min-w-0 text-body truncate"
        style={() => ({ color: selected() ? colors.text : colors.muted, fontWeight: selected() ? 600 : 500 })}
      >
        {title}
      </view>
      <view
        class="size-5 shrink-0 rounded-full items-center justify-center hover:bg-selected"
        focusable={false}
        accessibility={() => ({ role: "button", label: t("draft-tab-close", { name: title() }) })}
        onClick={() => close([tab])}
      >
        {() =>
          changed() && (
            <view class="absolute inset-0 items-center justify-center group-hover:opacity-0">
              <view class="size-[7px] rounded-full" style={{ background: colors.accent }} />
            </view>
          )
        }
        <view style={() => ({ opacity: selected() && !changed() ? 1 : 0, groupHover: { opacity: 1 } })}>
          <Icon name="x" size={13} color={colors.muted} />
        </view>
      </view>
      {menu}
    </view>
  );
}

export function Tabs() {
  return (
    <view class="grow min-w-0 items-center" style={{ gap: GAP }} accessibility={{ role: "group", label: t("draft-tabs") }}>
      <For each={tabs} by={({ key }) => key}>
        {(tab) => <TabButton tab={untrack(tab)} />}
      </For>
      <IconButton icon="plus" size={16} label={t("draft-tab-new")} onClick={newTab} />
    </view>
  );
}
