import {
  createMemo,
  createSignal,
  onCleanup,
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { createContextMenu, enter, Loading, Scrollbar, t } from "@lantharos/kontur";
import { closeDocument, openDocument, type Item } from "../commands.ts";
import { Problem } from "../shell/problem.tsx";
import { fitPages } from "../shell/shape.ts";
import { Stage } from "../shell/stage.tsx";
import { Zoom } from "../shell/zoom.tsx";
import { selectionItems } from "./actions.ts";
import type { Size } from "./column.ts";
import { FindBar } from "./findBar.tsx";
import { readingGestures } from "./gestures.ts";
import { Pages } from "./pages.tsx";
import { createReader, type Reader } from "./reader.ts";

/** How far pages fade below the top of the window. */
const FADE = 18;

const [reading, read] = createSignal<Reader | null>(null);
/** The document that's open, once it was read. */
export const reader = reading;

function Reading({ id, item, sizes }: { id: number; item: Item; sizes: readonly Size[] }) {
  const reader = untrack(() => createReader(id, item, sizes));
  read(() => reader);
  untrack(() => fitPages(reader.width(), reader.length()));
  onCleanup(() => read(null));
  const { find, room, offset, last, length, width, spare, across, scrollTo, scrollBy, panBy } = reader;
  const { onMenu, menu } = createContextMenu(() => selectionItems(reader));
  const [near, approach] = createSignal(false);
  return (
    <Stage flush>
      <view
        class="absolute inset-0 overflow-hidden"
        style={() => ({ scrollFade: [Math.min(FADE, offset()), 0] })}
        onLayout={reader.resize}
        onMenu={onMenu}
        onHover={approach}
        {...readingGestures(reader)}
      >
        <Pages reader={reader} />
        {menu}
      </view>
      <Scrollbar
        near={near}
        scroller={{ offset, end: last, visible: () => room()[1], content: length, to: scrollTo, by: scrollBy }}
      />
      <Scrollbar
        sideways
        near={near}
        scroller={{
          offset: () => spare() - across(),
          end: () => spare() * 2,
          visible: () => room()[0],
          content: width,
          to: (left) => panBy(spare() - left - across()),
          by: (delta) => panBy(-delta),
        }}
      />
      <Zoom zoom={reader.zoom} />
      {() => find.open() && <FindBar find={find} />}
    </Stage>
  );
}

let opened = 0;

function Opened({ item }: { item: Item }) {
  const id = ++opened;
  const [sizes, know] = createSignal<readonly Size[] | null>(null);
  const [problem, fail] = createSignal<string | null>(null);
  let left = false;
  void openDocument(id, item.path).then(
    (sizes) => (left ? closeDocument(id) : know(sizes)),
    (problem: Error) => fail(problem.message),
  );
  onCleanup(() => {
    left = true;
    void closeDocument(id);
  });
  return () => {
    const known = sizes();
    if (known) return <Reading id={id} item={item} sizes={known} />;
    return (
      <Stage flush>
        {problem() ? (
          <Problem item={item} title={t("magpie-document-cant-open")} detail={problem()!} />
        ) : (
          <Loading label={item.name} />
        )}
      </Stage>
    );
  };
}

/** The document that's open. */
export function DocumentView({ item }: { item: Accessor<Item> }) {
  const version = createMemo(() => `${item().modified} ${item().path}`);
  return (
    <view class="grow flex-col min-h-0" style={enter(0, 0, 0.985, 180)}>
      {() => {
        version();
        return <Opened item={untrack(item)} />;
      }}
    </view>
  );
}
