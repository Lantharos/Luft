import { batch, createEffect, createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";

const REVEAL = 24;
const FADE = 18;

/** Follows how far a view is scrolled. Spread `port` on the view that clips. */
export function createScroller(content: Accessor<number>) {
  const [width, setWidth] = createSignal(0);
  const [visible, setVisible] = createSignal(0);
  const [wanted, want] = createSignal(0);
  const end = createMemo(() => Math.max(0, content() - visible()));
  const offset = createMemo(() => Math.min(end(), wanted()));
  createEffect(() => {
    if (visible()) want((value) => Math.min(end(), value));
  });
  const to = (top: number) => want(Math.min(end(), Math.max(0, top)));
  const by = (delta: number) => to(offset() + delta);

  /** Scrolls no further than it takes to show what lies between two distances from the top of the content. */
  function reveal(top: number, bottom: number, margin = 0) {
    if (visible()) untrack(() => to(Math.min(top - margin, Math.max(offset(), bottom + margin - visible()))));
  }

  /** Page Up, Page Down, Home and End. */
  function key(name: string): boolean {
    const page = Math.max(40, visible() - 60);
    if (name === "Prior") by(-page);
    else if (name === "Next") by(page);
    else if (name === "Home") to(0);
    else if (name === "End") to(end());
    else return false;
    return true;
  }

  const port = {
    onLayout: (w: number, h: number) =>
      batch(() => {
        setWidth(w);
        setVisible(h);
      }),
    onReveal: (top: number, bottom: number) => reveal(top + offset(), bottom + offset(), REVEAL),
  };
  const fade = (): [number, number] => [Math.min(FADE, offset()), Math.min(FADE, end() - offset())];
  return { width, visible, content, offset, end, to, by, reveal, key, port, fade };
}

export type Scroller = ReturnType<typeof createScroller>;
