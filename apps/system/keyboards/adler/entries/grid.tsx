import { createEffect, createMemo, createSignal, For, untrack, type Accessor, type Child } from "@lantharos/adler";
import { Attached, attachedGap, beside, colors, createScroller, createTooltip, enter, graphemes, picked, Scrollbar } from "@lantharos/kontur";

const GAP = 8;
const TILE = 56;
const STEP = TILE + GAP;
const PANEL = 52;
const NARROWEST = 158;

interface EntryGridProps<T, K> {
  label: string;
  items: Accessor<readonly T[]>;
  by: (item: T) => K;
  /** What’s typed, and what comes out of it. */
  from: (item: T) => string;
  to: (item: T) => string;
  /** What’s wrong with an entry. */
  problem?: (item: T) => string | undefined;
  open: Accessor<K | null>;
  show: (key: K | null) => void;
  /** The fields of the open entry. */
  fields: (item: Accessor<T>) => Child;
  fieldsWidth: number;
}

/** Entries of something typed and what comes out, as tiles. The fields of the open one hang from it. */
export function EntryGrid<T, K>(props: EntryGridProps<T, K>) {
  const { items, by, open, show } = props;
  const [near, approach] = createSignal(false);
  const [height, setHeight] = createSignal(0);
  const scroller = createScroller(height);
  const { offset, visible, width } = scroller;
  const columns = createMemo(() => Math.max(1, Math.floor((width() + GAP) / (NARROWEST + GAP))));
  const size = createMemo(() => Math.round((width() - GAP * (columns() - 1)) / columns()));
  const at = (index: number) => ({
    left: Math.round(((index % columns()) * (width() + GAP)) / columns()),
    top: Math.floor(index / columns()) * STEP,
  });
  const openAt = createMemo(() => items().findIndex((item) => by(item) === open()));
  createEffect(() => {
    const rows = Math.ceil(items().length / columns()) * STEP - GAP;
    const needed = openAt() === -1 ? 0 : at(openAt()).top + TILE + attachedGap + PANEL;
    setHeight(Math.max(0, rows, needed));
  });
  createEffect(() => {
    if (openAt() === -1 || !visible()) return;
    const { top } = at(openAt());
    untrack(() => scroller.reveal(top, top + TILE + attachedGap + PANEL));
  });
  const from = createMemo(() => Math.max(0, Math.floor(offset() / STEP) - 1) * columns());
  const count = createMemo(() => (Math.ceil(visible() / STEP) + 3) * columns());
  const shown = createMemo(() =>
    items()
      .slice(from(), from() + count())
      .map((item, index) => ({ item, index: from() + index })),
  );

  const tile = (entry: Accessor<{ item: T; index: number }>) => {
    const key = by(untrack(entry).item);
    const item = () => entry().item;
    const active = createMemo(() => open() === key);
    const problem = createMemo(() => props.problem?.(item()));
    const { hover, tooltip } = createTooltip(() => problem() ?? "");
    const ends = createMemo(() => props.to(item()));
    return (
      <view
        class="absolute items-center gap-2.5 px-4 rounded-row"
        style={() => ({
          x: at(entry().index).left,
          y: at(entry().index).top,
          width: size(),
          height: TILE,
          background: active() ? picked() : colors.raised,
          hover: active() ? undefined : { background: colors.hover },
        })}
        accessibility={() => ({ role: "button", label: `${props.from(item())} ${ends()}`, checked: active() })}
        onHover={(inside) => hover(inside && !!problem())}
        onClick={() => show(active() ? null : key)}
      >
        <view
          class="text-body shrink-0"
          style={() => ({ family: "mono", color: problem() ? colors.danger : colors.muted })}
        >
          {() => props.from(item()) || " "}
        </view>
        <view class="grow" />
        <view class="min-w-0 truncate" style={() => ({ fontSize: graphemes(ends()).length > 1 ? 15 : 21, fontWeight: 500 })}>
          {ends}
        </view>
        {tooltip}
      </view>
    );
  };
  const opened = createMemo(() => (openAt() === -1 ? null : open()));

  return (
    <view
      class="grow min-h-0"
      accessibility={{ role: "list", label: props.label }}
      focusRing={false}
      focusable={false}
      onHover={approach}
      onClick={() => show(null)}
      smoothScroll
      onScroll={(delta) => scroller.by(delta)}
      {...scroller.port}
    >
      <view class="grow overflow-hidden" style={() => ({ scrollFade: scroller.fade() })}>
        <view
          class="absolute left-0 right-0"
          style={() => ({ height: height(), y: -offset(), settle: "follow" })}
        >
          <view class="absolute inset-0" focusGroup>
            <For each={() => (width() ? shown() : [])} by={({ item }) => by(item)}>
              {tile}
            </For>
          </view>
          {() => {
            if (opened() === null) return null;
            const item = createMemo(() => items()[openAt()] ?? untrack(items)[0]!);
            const piece = () => ({ left: at(Math.max(0, openAt())).left, width: size() });
            return (
              <view
                class="absolute flex-col"
                style={() => ({ ...enter(0, -6, 1, 180), inset: [at(Math.max(0, openAt())).top + TILE + attachedGap, 0, null, 0] })}
              >
                <Attached piece={piece} controls={() => beside(piece(), props.fieldsWidth, width())}>
                  <view class="items-center gap-2 px-2" style={{ height: PANEL }} onClick={() => {}} focusable={false}>
                    {props.fields(item)}
                  </view>
                </Attached>
              </view>
            );
          }}
        </view>
      </view>
      <Scrollbar scroller={scroller} near={near} />
    </view>
  );
}
