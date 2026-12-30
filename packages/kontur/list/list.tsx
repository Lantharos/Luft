import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  focusNode,
  For,
  onKey,
  onModifiers,
  untrack,
  type Accessor,
  type AdlerNode,
  type Child,
  type Key,
  type ViewProps,
} from "@lantharos/adler";
import { textFocused } from "../input/focus.ts";
import { ContextMenu, type MenuItem } from "../overlay/menu.tsx";
import { dialogOpen } from "../overlay/stack.ts";
import { Scrollbar } from "../scroll/scrollbar.tsx";
import { createScroller } from "../scroll/scroller.ts";
import { colors } from "../theme/colors.ts";
import { createFinder } from "./find.ts";
import { createGeometry, type ListSection } from "./geometry.ts";
import { createMarquee } from "./marquee.tsx";
import type { Selection } from "./selection.ts";

const DOUBLE = 400;
const GAP = 6;

export interface ListProps<T, K> {
  label: string;
  items: Accessor<readonly T[]>;
  selection: Selection<T, K>;
  rowHeight: number | Accessor<number>;
  children: (item: Accessor<T>) => Child;
  /** Lays items out as a grid with this many columns for the width it gets. */
  columns?: (width: number) => number;
  /** Headings, in order, with how many items follow each. */
  sections?: Accessor<readonly ListSection[] | null>;
  /** Lets typing jump to an item. */
  name?: (item: T) => string;
  onOpen?: (item: T) => void;
  /** Opens on the first click, for choosing one item and moving on. */
  openOnClick?: boolean;
  /** What a right click offers for these items, or for the list itself when there are none. */
  menu?: (items: T[]) => MenuItem[][];
  /** Dropping, dragging out and middle clicks for one item. */
  item?: (item: T) => Pick<ViewProps, "onFiles" | "givesFiles" | "onMiddleClick">;
  onFiles?: ViewProps["onFiles"];
  /** Takes the list’s keys whenever nothing else has them. */
  main?: boolean;
  /** Goes back to the top when this changes. */
  location?: Accessor<unknown>;
  empty?: Child;
  /** Space at both sides, where a drag can start. */
  margin?: number;
}

/** A list or grid of any length that builds only what's in sight. */
export function List<T, K>(props: ListProps<T, K>) {
  const { items, selection, name, onOpen, margin = 20 } = props;
  const { by } = selection;
  const read = props.rowHeight;
  const rowHeight = typeof read === "function" ? read : () => read;
  const grid = !!props.columns;
  const [height, setHeight] = createSignal(0);
  const scroller = createScroller(height);
  const { offset, visible } = scroller;
  const width = createMemo(() => Math.max(0, scroller.width() - 2 * margin));
  const columns = createMemo(() => Math.max(1, props.columns?.(width()) ?? 1));
  const geometry = createGeometry(() => items().length, props.sections ?? (() => null), columns, rowHeight);
  createEffect(() => setHeight(geometry.height()));
  const [near, approach] = createSignal(false);
  const [menu, open] = createSignal<{ x: number; y: number; groups: MenuItem[][] } | null>(null);
  const held = { shift: false, add: false };
  onModifiers(({ shift, ctrl, logo }) => Object.assign(held, { shift, add: ctrl || logo }));

  const marquee = createMarquee({
    scroller,
    geometry,
    margin,
    width,
    begin: () => {
      const kept = held.add ? [...selection.keys()] : [];
      return (indices) => selection.choose([...kept, ...indices.map((index) => by(items()[index]!))]);
    },
  });
  const shown = createMemo(() =>
    geometry
      .ranges(offset(), offset() + visible())
      .flatMap(({ from, to }) => items().slice(from, to).map((item, i) => ({ item, index: from + i }))),
  );

  if (props.location) {
    let seen = false;
    createEffect(() => {
      props.location!();
      if (seen) untrack(() => scroller.to(0));
      seen = true;
    });
  }
  let revealed: unknown;
  createEffect(() => {
    const target = selection.target();
    if (!target || target === revealed || !visible()) return;
    const index = untrack(selection.index);
    if (index === -1) return;
    revealed = target;
    untrack(() => {
      const { top } = geometry.position(index);
      scroller.reveal(index < columns() ? 0 : top, top + rowHeight(), grid ? 0 : 4);
    });
  });

  let last: { key: K; time: number } | undefined;
  function click(item: T) {
    const key = by(item);
    focusNode(node);
    if (held.shift) return selection.extend(key);
    if (held.add) return selection.toggle(key);
    if (props.openOnClick) return onOpen?.(item);
    const again = last?.key === key && Date.now() - last.time < DOUBLE;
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
  function press(key: Key): boolean {
    const count = items().length;
    if (!count || key.alt) return false;
    const at = selection.index();
    if (key.ctrl || key.logo) {
      if (key.key.toLowerCase() !== "a" || !selection.multiple) return false;
      selection.selectAll();
      return true;
    }
    const go = (index: number) => {
      const next = by(items()[Math.max(0, Math.min(count - 1, index))]!);
      if (key.shift) selection.extend(next);
      else selection.select(next);
      return true;
    };
    const page = Math.max(1, Math.floor(visible() / rowHeight())) * columns();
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
        return go(at - page);
      case "Next":
        return go(at + page);
      case "Return":
      case "KP_Enter":
        if (at === -1 || !onOpen) return false;
        if (!key.repeat) onOpen(items()[at]!);
        return true;
      case "Escape":
        if (!selection.keys().size) return false;
        selection.clear();
        return true;
      case "Menu":
      case "F10": {
        if (!props.menu || (key.key === "F10" && !key.shift)) return false;
        const point = at === -1 ? { top: 0, column: 0 } : geometry.position(at);
        const x = margin + ((point.column + 0.5) * width()) / columns();
        openMenu(x, point.top - offset() + rowHeight() / 2, items()[at]);
        return true;
      }
    }
    if (!name || !key.text || /[\x00-\x1f\x7f]/.test(key.text) || (key.key === "space" && !finder.typing())) return false;
    const found = finder.find(key.text, at);
    if (found !== -1) go(found);
    return true;
  }
  if (props.main)
    onKey((key) => {
      if (!textFocused() && !dialogOpen() && !menu()) return press(key);
    });

  const row = (shownItem: Accessor<{ item: T; index: number }>) => {
    const { item } = untrack(shownItem);
    const key = by(item);
    const extra = props.item?.(item);
    const selected = () => selection.has(key);
    let origin = { x: 0, y: 0 };
    return (
      <view
        class="absolute items-center justify-center overflow-hidden"
        focusRing={() => shownItem().index === (selection.index() === -1 ? shown()[0]!.index : selection.index())}
        style={() => {
          const { top, column } = geometry.position(shownItem().index);
          const cell = width() / columns();
          const gap = grid ? GAP : 0;
          origin = { x: margin + column * cell + gap / 2, y: top - offset() + gap / 2 };
          return {
            inset: [0, null, null, origin.x],
            y: origin.y,
            settle: "follow",
            width: cell - gap,
            height: rowHeight() - gap,
            radius: 12,
            background: selected() ? colors.selected : undefined,
            hover: { background: selected() ? colors.selected : colors.hover },
            pressed: { background: colors.selected },
          };
        }}
        accessibility={() => ({ role: "listitem", label: name?.(shownItem().item), checked: selected() })}
        onClick={() => click(shownItem().item)}
        onMenu={props.menu && ((x, y) => openMenu(origin.x + x, origin.y + y, shownItem().item))}
        {...extra}
      >
        {props.children(() => shownItem().item)}
      </view>
    );
  };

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
      onScroll={(delta) =>
        batch(() => {
          scroller.by(delta);
          marquee.update();
        })
      }
      {...scroller.port}
    >
      <view class="grow min-w-0 overflow-hidden" style={() => ({ scrollFade: scroller.fade() })}>
        <For each={() => geometry.headings(offset(), offset() + visible())} by={(section) => section.key}>
          {(section) => (
            <view
              class="absolute h-9 items-center gap-2 px-3 text-label"
              style={() => ({ inset: [0, margin, null, margin], y: section().top - offset(), settle: "follow" })}
            >
              <view class="font-semibold truncate" accessibility={{ role: "heading" }}>{() => section().label}</view>
              <view class="text-body text-muted">{() => section().count}</view>
            </view>
          )}
        </For>
        <For each={shown} by={({ item }) => by(item)}>
          {row}
        </For>
        {marquee.overlay}
      </view>
      {() => !items().length && props.empty}
      <Scrollbar scroller={scroller} near={near} />
      {() => {
        const at = menu();
        return at && <ContextMenu {...at} onClose={() => open(null)} />;
      }}
    </view>
  ) as AdlerNode;
  return node;
}
