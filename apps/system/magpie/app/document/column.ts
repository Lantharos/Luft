import { batch, createMemo, createSignal, windowScale } from "@lantharos/adler";

/** A page's width and height, in points. */
export type Size = readonly [number, number];

/** How large a point of a page is on paper, in pixels of the window. */
export const PAPER = 96 / 72;
/** The space around the pages and between them, in points. */
export const AROUND = 8;
const BETWEEN = 10;
/** How large pages get on their own in a wide window. */
const COMFORTABLE = PAPER * 1.25;
const [SMALLEST, LARGEST] = [PAPER / 4, PAPER * 8];
const STEP = 1.25;

/** A length that ends where a pixel of the screen does. */
export const exact = (length: number) => Math.round(length * windowScale()) / windowScale();

const within = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));

/** Where the pages of a document lie below each other, and what of them is in sight. */
export function createColumn(sizes: readonly Size[], page: number) {
  const widest = Math.max(...sizes.map(([width]) => width));
  const tops: number[] = [];
  let end = AROUND;
  for (const [, height] of sizes) {
    tops.push(end);
    end += height + BETWEEN;
  }
  const length = end - BETWEEN + AROUND;

  const [room, measure] = createSignal<Size>([0, 0]);
  /** Null while pages are as wide as the window lets them be. */
  const [wanted, want] = createSignal<number | null>(null);
  /** What lies at the top of the window, in points, and how far that is moved aside, in pixels. */
  const [top, setTop] = createSignal(page ? tops[page]! - AROUND : 0);
  const [aside, setAside] = createSignal(0);

  const fitting = createMemo(() =>
    room()[0] ? within(room()[0] / (widest + AROUND * 2), SMALLEST, COMFORTABLE) : PAPER,
  );
  const scale = createMemo(() => wanted() ?? fitting());
  const last = createMemo(() => Math.max(0, length * scale() - room()[1]));
  /** How far the column is scrolled, in pixels. */
  const offset = createMemo(() => exact(within(top() * scale(), 0, last())));
  const spare = createMemo(() => Math.max(0, ((widest + AROUND * 2) * scale() - room()[0]) / 2));
  const across = createMemo(() => exact(within(aside(), -spare(), spare())));

  const scrollTo = (to: number) => setTop(within(to, 0, last()) / scale());
  const scrollBy = (delta: number) => scrollTo(offset() + delta);
  const panBy = (delta: number) => setAside(within(across() + delta, -spare(), spare()));

  /** Zooms while what's at a point of the window stays there, which is its middle unless said otherwise. */
  function zoomTo(next: number | null, [x, y]: Size = [room()[0] / 2, room()[1] / 2]) {
    const before = scale();
    const [down, right] = [(offset() + y) / before, (x - room()[0] / 2 - across()) / before];
    batch(() => {
      want(next === null ? null : within(next, SMALLEST, LARGEST));
      setAside(x - room()[0] / 2 - right * scale());
      scrollTo(down * scale() - y);
    });
  }

  /** The first page that ends below a distance from the top of the window. */
  function at(below: number): number {
    const where = (offset() + below) / scale();
    let [low, high] = [0, sizes.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (tops[middle]! + sizes[middle]![1] < where) low = middle + 1;
      else high = middle;
    }
    return low;
  }
  /** The left and the top of a page in the window. */
  const corner = (page: number): [number, number] => [
    exact((room()[0] - sizes[page]![0] * scale()) / 2 + across()),
    exact(tops[page]! * scale()) - offset(),
  ];

  return {
    room,
    resize: (width: number, height: number) => measure([width, height]),
    scale,
    offset,
    last,
    length: () => length * scale(),
    width: () => (widest + AROUND * 2) * scale(),
    spare,
    across,
    corner,
    /** The page in the middle of the window. */
    page: createMemo(() => at(room()[1] / 2)),
    /** The first and the last page in sight. */
    sight: createMemo((): readonly [number, number] => [at(0), at(room()[1])]),
    scrollTo,
    scrollBy,
    panBy,
    goTo: (page: number) => scrollTo((tops[within(page, 0, sizes.length - 1)]! - AROUND) * scale()),
    /** The page a point of the window is on, or the closest one, and where on it that is. */
    pageAt(x: number, y: number) {
      const page = at(y);
      const [left, above] = corner(page);
      return { page, x: (x - left) / scale(), y: (y - above) / scale() };
    },
    zoomBy: (factor: number, at?: Size) => zoomTo(scale() * factor, at),
    zoom: {
      level: () => scale() / PAPER,
      zoomed: createMemo(() => wanted() !== null),
      smallest: () => scale() <= SMALLEST,
      zoomIn: () => zoomTo(scale() * STEP),
      zoomOut: () => zoomTo(scale() / STEP),
      toggle: () => zoomTo(wanted() === null ? PAPER : null),
      fit: () => zoomTo(null),
    },
  };
}
