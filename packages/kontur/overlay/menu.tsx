import { createSignal, createSubmenu, screen, untrack, type Child, type Key, type PopupProps } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { Spinner } from "../controls/spinner.tsx";
import { colors } from "../theme/colors.ts";
import { MenuPopup } from "./popup.tsx";

export interface MenuItem {
  label: string;
  icon?: string;
  /** Artwork in place of an icon. */
  leading?: () => Child;
  /** A shortcut or short detail at the end of the row. */
  hint?: string;
  checked?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  run?: () => void;
  /** Null while its items are on their way. */
  submenu?: () => MenuItem[][] | null;
}

interface MenuProps extends Pick<PopupProps, "side" | "align" | "gap" | "shift"> {
  /** Related items, with a line between one group and the next. */
  groups: MenuItem[][];
  /** Fits its longest item when left out. */
  width?: number;
  onClose: () => void;
  /** Closes the menus this one opened from as well. */
  onDone?: () => void;
  /** Starts on the checked item, or the first. */
  focusFirst?: boolean;
}

const ROW = 34;
const LINE = 9;
/** Room a menu leaves above and below it on a small screen. */
const MARGIN = 48;

export function Menu({ groups, width, onClose, onDone = onClose, focusFirst, ...placement }: MenuProps) {
  const items = groups.flat();
  const tops: number[] = [];
  let total = 0;
  for (const group of groups) {
    if (total) total += LINE;
    for (const _ of group) {
      tops.push(total);
      total += ROW;
    }
  }
  const height = Math.min(total, untrack(screen).height - 2 * MARGIN);
  const checked = items.findIndex((item) => item.checked);
  const [lit, light] = createSignal(focusFirst ? Math.max(0, checked) : -1);
  const within = (offset: number) => Math.max(0, Math.min(total - height, offset));
  const [offset, scroll] = createSignal(within((tops[checked] ?? 0) - height / 2 + ROW / 2));
  const child = createSubmenu();
  const icons = items.some((item) => item.icon);

  function run(index: number, keyboard = false) {
    const item = items[index];
    if (!item || item.disabled) return;
    if (item.submenu) return child.open(index, keyboard);
    onDone();
    item.run?.();
  }
  function move(from: number, by: number) {
    let next = from;
    do next = (next + by + items.length) % items.length;
    while (items[next]!.disabled && next !== from);
    child.close();
    light(next);
    scroll((value) => within(Math.min(tops[next]!, Math.max(value, tops[next]! + ROW - height))));
  }
  function onKey({ key, text, shift }: Key) {
    if (key === "Escape" || key === "Left") {
      if (child.active() !== null) child.close();
      else if (key === "Escape" || placement.side === "right") onClose();
    } else if (key === "Down" || (key === "Tab" && !shift)) move(lit(), 1);
    else if (key === "Up" || key === "Tab" || key === "ISO_Left_Tab") move(lit() < 0 ? 0 : lit(), -1);
    else if (key === "Home") move(items.length - 1, 1);
    else if (key === "End") move(0, -1);
    else if (key === "Right") {
      if (items[lit()]?.submenu) run(lit(), true);
    } else if (key === "Return" || key === "KP_Enter" || key === "space") run(lit(), true);
    else if (text) {
      const start = lit() + 1;
      const order = [...items.keys()].map((i) => (start + i) % items.length);
      const match = order.find((i) => items[i]!.label.toLowerCase().startsWith(text.toLowerCase()));
      if (match !== undefined) move(match - 1, 1);
    }
  }

  let index = -1;
  const row = (item: MenuItem) => {
    const at = ++index;
    const ink = item.destructive ? colors.danger : colors.text;
    return (
      <view
        class="shrink-0 items-center gap-2.5 px-2.5 rounded-row"
        style={() => ({
          height: ROW,
          color: ink,
          opacity: item.disabled ? 0.45 : 1,
          background: lit() === at && !item.disabled ? colors.controlHover : undefined,
        })}
        focusable={false}
        accessibility={{ role: "menuitem", label: item.label, checked: item.checked, disabled: item.disabled }}
        onHover={(over) => {
          if (item.submenu) child.hover(at, over);
          else if (over) child.close();
          if (over) light(at);
        }}
        onClick={() => run(at)}
      >
        {item.leading?.() ??
          (item.icon ? <Icon name={item.icon} size={16} color={ink} /> : icons && <view class="w-4" />)}
        <view class="grow min-w-0 text-body truncate">{item.label}</view>
        {item.hint && <view class="pl-4 text-muted text-caption">{item.hint}</view>}
        {item.checked && <Icon name="check" size={15} color={colors.accent} />}
        {item.submenu && <Icon name="go-next" size={13} color={colors.muted} />}
        {() => {
          if (!item.submenu || child.active() !== at) return;
          const groups = item.submenu();
          const beside = { side: "right", align: "start", gap: 7, shift: -5, onClose: child.close } as const;
          return groups ? (
            <Menu {...beside} groups={groups} focusFirst={child.focusFirst()} onDone={onDone} />
          ) : (
            <MenuPopup {...beside} onKey={({ key }) => (key === "Escape" || key === "Left") && child.close()}>
              <view class="items-center justify-center" style={{ height: ROW }}>
                <Spinner />
              </view>
            </MenuPopup>
          );
        }}
      </view>
    );
  };

  return (
    <MenuPopup {...placement} width={width} onClose={onClose} onKey={onKey}>
      <view
        class="flex-col overflow-hidden"
        style={() => ({ height, scrollFade: [Math.min(14, offset()), Math.min(14, total - height - offset())] })}
        onScroll={(delta) => scroll((value) => within(value + delta))}
        smoothScroll
      >
        <view class="flex-col shrink-0" style={() => ({ y: -offset(), settle: "follow" })}>
          {groups.map((group, i) => (
            <>
              {i > 0 && <view class="h-px shrink-0 mx-2.5 my-1 bg-line" />}
              {group.map(row)}
            </>
          ))}
        </view>
      </view>
    </MenuPopup>
  );
}

/** A menu at the pointer. Put it in the view that was right-clicked. */
export function ContextMenu({
  x,
  y,
  groups,
  onClose,
}: {
  x: number;
  y: number;
  groups: MenuItem[][];
  onClose: () => void;
}): Child {
  return (
    <view class="absolute size-px" style={{ inset: [y, null, null, x] }}>
      <Menu groups={groups} side="bottom" align="start" onClose={onClose} />
    </view>
  );
}

/** Opens a menu where a view was right-clicked. Give the view `onMenu` and put `menu` inside it. */
export function createContextMenu(groups: () => MenuItem[][]) {
  const [point, open] = createSignal<{ x: number; y: number; groups: MenuItem[][] } | null>(null);
  return {
    onMenu(x: number, y: number) {
      const items = untrack(groups);
      if (items.length) open({ x, y, groups: items });
    },
    menu: () => {
      const at = point();
      return at && <ContextMenu {...at} onClose={() => open(null)} />;
    },
  };
}
