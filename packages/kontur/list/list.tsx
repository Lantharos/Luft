import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  focusNode,
  For,
  onKey,
  onModifiers,
  shortcutKey,
  tone,
  untrack,
  type Accessor,
  type AdlerNode,
  type Child,
  type Key,
  type ViewProps,
} from "@lantharos/adler";
import { DOUBLE_CLICK } from "../input/clicks.ts";
import { textFocused } from "../input/focus.ts";
import { ContextMenu, type MenuItem } from "../overlay/menu.tsx";
import { onTop } from "../overlay/stack.ts";
import { Scrollbar } from "../scroll/scrollbar.tsx";
import { createScroller } from "../scroll/scroller.ts";
import { colors } from "../theme/colors.ts";
import { createFinder } from "./find.ts";
import { createGeometry, type ListSection } from "./geometry.ts";
import { createMarquee } from "./marquee.tsx";
import type { Selection } from "./selection.ts";

const GAP = 6;
const RING = 3;
/** How far to scroll with Ctrl held for one step of zoom. */
const ZOOM = 40;

export interface ListProps<T, K> {
  label: string;
  items: Accessor<readonly T[]>;
  selection: Selection<T, K>;
  rowHeight: number | Accessor<number>;
  children: (item: Accessor<T>) => Child;
  /** Lays items out as a grid with this many columns for the width it gets. */
  columns?: (width: number) => number;
  /** Shows pictures in their own shapes, in rows about this tall that reach both edges. */
  wall?: {
    height: Accessor<number>;
    /** How wide an item is for its height, or null for one that keeps to the columns. */
    shape: (item: T) => number | null;
    /** Whether an item covers its whole place, and is marked with a ring instead of a colour behind it. */
    covers: (item: T) => boolean;
  };
  /** Headings, in order, with how many items follow each. */
  sections?: Accessor<readonly ListSection[] | null>;
  /** Lets typing jump to an item. */
  name?: (item: T) => string;
  /** Takes what is typed instead of jumping to an item, such as to search for it. */
  onType?: (text: string) => void;
  onOpen?: (item: T) => void;
  /** Opens everything that’s selected when Enter is pressed with several items selected. */
  onOpenSeveral?: (items: T[]) => void;
  /** Opens on the first click, for choosing one item and moving on. */
  openOnClick?: boolean | ((item: T) => boolean);
  /** Takes the keys the list has no use for. */
  onKey?: (key: Key) => boolean | void;
  /** Scrolling with Ctrl held, one step at a time. */
  onZoom?: (step: 1 | -1) => void;
  /** What a right click offers for these items, or for the list itself when there are none. */
  menu?: (items: T[]) => MenuItem[][];
  /** Items that are on their way out, or can’t be chosen. */
  faded?: (item: T) => boolean;
  /** Dropping, dragging out and middle clicks for one item. */
  item?: (item: T) => Pick<ViewProps, "onFiles" | "givesFiles" | "onMiddleClick">;
  onFiles?: ViewProps["onFiles"];
  /** Takes the list’s keys whenever nothing else has them. */
  main?: boolean;
  /** Goes back to the top when this changes, or as far down as `start` says. */
  location?: Accessor<unknown>;
  start?: () => number;
  /** Hears how far the list is scrolled. */
  onOffset?: (offset: number) => void;
  empty?: () => Child;
  /** Scrolls away above the items. */
  lead?: Child;
  /** Space at both sides, where a drag can start. */
  margin?: number;
}

/** A list or grid of any length that builds only what's in sight. */
export function List<T, K>(props: ListProps<T, K>) {
  const { items, selection, name, onOpen, wall, lead, margin = 20 } = props;
  const { by } = selection;
  const read = props.rowHeight;
  const rowHeight = typeof read === "function" ? read : () => read;
  const grid = !!props.columns;
  const gap = grid ? GAP : 0;
  const [above, setAbove] = createSignal<number | null>(lead ? null : 0);
  const [height, setHeight] = createSignal(0);
  const scroller = createScroller(height);
  const { offset, visible } = scroller;
  const width = createMemo(() => Math.max(0, scroller.width() - 2 * margin));
  const columns = createMemo(() => Math.max(1, props.columns?.(width()) ?? 1));
  const geometry = createGeometry({
    count: () => items().length,
    sections: props.sections ?? (() => null),
    width,
    columns,
    rowHeight,
    gap,
    shape: wall && (() => (index) => wall.shape(items()[index]!)),
    pictureHeight: wall?.height,
  });
  /** How far the items are scrolled, past what’s above them. */
  const depth = () => offset() - (above() ?? 0);
  createEffect(() => setHeight((above() ?? 0) + geometry.height()));
  const [near, approach] = createSignal(false);
  const [menu, open] = createSignal<{ x: number; y: number; groups: MenuItem[][] } | null>(null);
  const held = { shift: false, add: false };
  onModifiers(({ shift, ctrl, logo }) => Object.assign(held, { shift, add: ctrl || logo }));

  const marquee = createMarquee({
    scroller,
    geometry,
    margin,
    above: () => above() ?? 0,
    begin: () => {
      const kept = held.add ? [...selection.keys()] : [];
      return (indices) => selection.choose([...kept, ...indices.map((index) => by(items()[index]!))]);
    },
  });
  const shown = createMemo(() =>
    (above() === null ? [] : geometry.ranges(depth(), depth() + visible())).flatMap(({ from, to }) =>
      items()
        .slice(from, to)
        .map((item, i) => ({ item, index: from + i })),
    ),
  );

  if (props.location)
    createEffect(() => {
      props.location!();
      untrack(() => scroller.to(props.start?.() ?? 0));
    });
  if (props.onOffset) createEffect(() => props.onOffset!(offset()));
  let revealed: unknown;
  createEffect(() => {
    const target = selection.target();
    if (!target || target === revealed || !visible()) return;
    const index = untrack(selection.index);
    if (index === -1) return;
    revealed = target;
    untrack(() => {
      const { top, height } = geometry.box(index);
      const start = (above() ?? 0) + top - gap / 2;
      scroller.reveal(geometry.step(index, -1) === index ? 0 : start, start + height + gap, grid ? 0 : 4);
    });
  });

  let last: { key: K; time: number } | undefined;
  function click(item: T) {
    const key = by(item);
    focusNode(node);
    if (held.shift) return selection.extend(key);
    if (held.add) return selection.toggle(key);
    if (typeof props.openOnClick === "function" ? props.openOnClick(item) : props.openOnClick) return onOpen?.(item);
    const again = last?.key === key && Date.now() - last.time <= DOUBLE_CLICK;
    last = again ? undefined : { key, time: Date.now() };
    if (again) onOpen?.(item);
    else selection.select(key);
  }
  function openMenu(x: number, y: number, item?: T) {
    if (item === undefined) selection.clear();
    else if (!selection.has(by(item))) selection.select(by(item));
    const groups = props.menu!(item === undefined ? [] : selection.items());
    if (groups.length) open({ x, y, groups });
  }

  const finder = createFinder(() => ({ length: items().length, at: (index) => name!(items()[index]!) }));
  let zoomed = 0;
  function scroll(delta: number) {
    if (held.add && props.onZoom) {
      zoomed += delta;
      if (Math.abs(zoomed) < ZOOM) return;
      props.onZoom(zoomed < 0 ? 1 : -1);
      zoomed = 0;
      return;
    }
    batch(() => {
      scroller.by(delta);
      marquee.update();
    });
  }
  const press = (key: Key) => navigate(key) || !!props.onKey?.(key);
  function navigate(key: Key): boolean {
    const count = items().length;
    if (!count || key.alt) return false;
    const at = selection.index();
    if (key.ctrl || key.logo) {
      if (shortcutKey(key) !== "a" || !selection.multiple) return false;
      selection.selectAll();
      return true;
    }
    const go = (index: number) => {
      const next = by(items()[Math.max(0, Math.min(count - 1, index))]!);
      if (key.shift) selection.extend(next);
      else selection.select(next);
      return true;
    };
    const page = visible() - rowHeight();
    switch (key.key) {
      case "Up":
        return go(at === -1 ? 0 : geometry.step(at, -1));
      case "Down":
        return go(at === -1 ? 0 : geometry.step(at, 1));
      case "Left":
      case "Right":
        return grid && go(at + (key.key === "Left" ? -1 : 1));
      case "Home":
        return go(0);
      case "End":
        return go(count - 1);
      case "Prior":
        return go(at === -1 ? 0 : geometry.jump(at, -page));
      case "Next":
        return go(at === -1 ? 0 : geometry.jump(at, page));
      case "Return":
      case "KP_Enter":
        if (at === -1 || !onOpen) return false;
        if (key.repeat) return true;
        if (props.onOpenSeveral && selection.items().length > 1) props.onOpenSeveral(selection.items());
        else onOpen(items()[at]!);
        return true;
      case "Escape":
        if (props.onKey?.(key)) return true;
        if (!selection.keys().size) return false;
        selection.clear();
        return true;
      case "Menu":
      case "F10": {
        if (!props.menu || (key.key === "F10" && !key.shift)) return false;
        const box = at === -1 ? { left: 0, top: 0, width: 0, height: 0 } : geometry.box(at);
        openMenu(margin + box.left + box.width / 2, box.top - depth() + box.height / 2, items()[at]);
        return true;
      }
    }
    if (!name || !key.text || /[\x00-\x1f\x7f]/.test(key.text) || (key.key === "space" && !finder.typing()))
      return false;
    if (props.onType) {
      props.onType(key.text);
      return true;
    }
    const found = finder.find(key.text, at);
    if (found !== -1) go(found);
    return true;
  }
  if (props.main)
    onKey((key) => {
      if (!textFocused() && onTop(node) && !menu()) return press(key);
    });

  const chosen = () => (selection.multiple ? tone(colors.accent) + "33" : colors.selected);
  const row = (shownItem: Accessor<{ item: T; index: number }>) => {
    const { item } = untrack(shownItem);
    const key = by(item);
    const { onFiles, ...extra } = props.item?.(item) ?? {};
    const [aimed, aim] = createSignal(false);
    const selected = () => selection.has(key) || aimed();
    const current = createMemo(() => shownItem().item);
    const picture = createMemo(() => !!wall && wall.covers(current()));
    let origin = { x: 0, y: 0 };
    return (
      <view
        class="absolute items-center justify-center overflow-hidden"
        focusRing={() => shownItem().index === (selection.index() === -1 ? shown()[0]!.index : selection.index())}
        style={() => {
          const { left, top, width, height } = geometry.box(shownItem().index);
          origin = { x: margin + left, y: top - depth() };
          return {
            inset: [0, null, null, origin.x],
            y: origin.y,
            settle: "follow",
            width,
            height,
            radius: picture() ? 8 : 12,
            opacity: props.faded?.(item) ? 0.5 : 1,
            background: selected() && !picture() ? chosen() : undefined,
            hover: picture() ? undefined : { background: selected() ? chosen() : colors.hover },
            pressed: picture() ? undefined : { background: selected() ? chosen() : colors.selected },
          };
        }}
        accessibility={() => ({ role: "listitem", label: name?.(shownItem().item), checked: selected() })}
        onClick={() => click(shownItem().item)}
        onMenu={props.menu && ((x, y) => openMenu(origin.x + x, origin.y + y, shownItem().item))}
        onFiles={
          onFiles && {
            ...onFiles,
            hover: (over) => {
              aim(over);
              onFiles.hover?.(over);
            },
            drop: (...files) => {
              aim(false);
              onFiles.drop(...files);
            },
          }
        }
        {...extra}
      >
        {props.children(current)}
        {() =>
          picture() &&
          selected() && (
            <view class="absolute inset-0" style={{ radius: 8, borderWidth: RING, borderColor: colors.accent }} />
          )
        }
      </view>
    );
  };

  const bare = createMemo(() => !items().length && !!props.empty);
  const node = (
    <view
      class="grow min-h-0 min-w-0"
      accessibility={{ role: "list", label: props.label }}
      focusRing={false}
      onFocusKey={press}
      onHover={approach}
      onClick={() => {
        focusNode(node);
        if (!held.add) selection.clear();
      }}
      onDrag={selection.multiple ? marquee.drag : undefined}
      onMenu={props.menu && openMenu}
      onFiles={props.onFiles}
      smoothScroll
      onScroll={scroll}
      {...scroller.port}
    >
      <view class="grow min-w-0 overflow-hidden" style={() => ({ scrollFade: scroller.fade() })}>
        {lead && (
          <view
            class="absolute flex-col"
            style={() => ({ inset: [0, margin, null, margin], y: -offset(), settle: "follow" })}
            onLayout={(_, h) => setAbove(h)}
          >
            {lead}
          </view>
        )}
        <For each={() => geometry.headings(depth(), depth() + visible())} by={(section) => section.key}>
          {(section) => (
            <view
              class="absolute h-9 items-center gap-2 px-3 text-label"
              style={() => ({ inset: [0, margin, null, margin], y: section().top - depth(), settle: "follow" })}
            >
              <view class="font-semibold truncate" accessibility={{ role: "heading" }}>
                {() => section().label}
              </view>
              <view class="text-body text-muted">{() => section().count}</view>
            </view>
          )}
        </For>
        <For each={shown} by={({ item }) => by(item)}>
          {row}
        </For>
        {marquee.overlay}
      </view>
      {() => bare() && <view class="absolute inset-0 flex-col">{props.empty}</view>}
      <Scrollbar scroller={scroller} near={near} />
      {() => {
        const at = menu();
        return at && <ContextMenu {...at} onClose={() => open(null)} />;
      }}
    </view>
  ) as AdlerNode;
  return node;
}
