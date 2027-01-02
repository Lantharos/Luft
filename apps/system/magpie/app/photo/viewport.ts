import { batch, createMemo, createSignal } from "@lantharos/adler";

const LARGEST = 32;
const STEP = 1.25;
const UNNOTICED = 1.001;

interface Place {
  scale: number;
  x: number;
  y: number;
}

/** Where a photo lies on its stage. A scale of 1 shows it as large as it is. */
export function createViewport() {
  const [stage, setStage] = createSignal<readonly [number, number]>([0, 0]);
  const [photo, setPhoto] = createSignal<readonly [number, number]>([0, 0]);
  const [turns, turn] = createSignal(0);
  const [flipped, setFlipped] = createSignal(false);
  /** Null while the whole photo is in sight, whatever size the window has. */
  const [wanted, want] = createSignal<Place | null>(null);
  const [jumping, jump] = createSignal(true);

  const turned = () => {
    const [width, height] = photo();
    return turns() % 2 ? ([height, width] as const) : ([width, height] as const);
  };
  const fitting = createMemo(() => {
    const [width, height] = turned();
    return width && stage()[0] ? Math.min(stage()[0] / width, stage()[1] / height, 1) : 1;
  });
  const clamped = ({ scale, x, y }: Place): Place => {
    const spare = (axis: 0 | 1) => Math.max(0, (turned()[axis] * scale - stage()[axis]) / 2);
    return {
      scale,
      x: Math.min(spare(0), Math.max(-spare(0), x)),
      y: Math.min(spare(1), Math.max(-spare(1), y)),
    };
  };
  const place = createMemo((): Place => {
    const at = wanted();
    return at ? clamped({ ...at, scale: Math.max(at.scale, fitting()) }) : { scale: fitting(), x: 0, y: 0 };
  });
  const scale = () => place().scale;

  function go(next: Place | null, glides: boolean) {
    batch(() => {
      jump(!glides);
      want(next);
    });
  }
  /** Zooms while what's at a point of the stage stays there, which is its middle unless said otherwise. */
  function zoomTo(scale: number, [x, y] = [stage()[0] / 2, stage()[1] / 2], glides = true) {
    const next = Math.min(LARGEST, scale);
    if (next <= fitting() * UNNOTICED) return go(null, glides);
    const from = place();
    const ratio = next / from.scale;
    const [right, down] = [x - stage()[0] / 2, y - stage()[1] / 2];
    go(
      clamped({ scale: next, x: right - (right - from.x) * ratio, y: down - (down - from.y) * ratio }),
      glides,
    );
  }

  return {
    stage,
    photo,
    place,
    scale,
    /** How large the whole photo fits on the stage. */
    fitting,
    /** How far it was turned, counting on past a full turn so that it never turns back the long way. */
    turns,
    flipped,
    /** Whether the last change is meant to be followed by the eye, and not by the hand. */
    jumping,
    zoomed: createMemo(() => wanted() !== null),

    resize: (width: number, height: number) =>
      batch(() => {
        jump(true);
        setStage([width, height]);
      }),
    /** Shows another photo, upright and whole. */
    show: (width: number, height: number) =>
      batch(() => {
        go(null, false);
        turn(0);
        setFlipped(false);
        setPhoto([width, height]);
      }),
    zoomTo,
    zoomBy: (factor: number, at?: [number, number], glides?: boolean) => zoomTo(scale() * factor, at, glides),
    zoomIn: () => zoomTo(scale() * STEP),
    zoomOut: () => zoomTo(scale() / STEP),
    fit: () => go(null, true),
    /** Goes between the whole photo and its own size. */
    toggle: (at?: [number, number]) => (wanted() ? go(null, true) : zoomTo(fitting() < 1 ? 1 : 2, at)),
    pan: (x: number, y: number) => {
      const from = place();
      if (wanted()) go(clamped({ scale: from.scale, x: from.x + x, y: from.y + y }), false);
    },
    turn: (by: 1 | -1) =>
      batch(() => {
        go(null, true);
        turn(turns() + by);
      }),
    /** Left and right change places as they are seen, however the photo is turned. */
    flip: () =>
      batch(() => {
        go(null, false);
        turn(-turns());
        setFlipped(!flipped());
      }),
  };
}

export type Viewport = ReturnType<typeof createViewport>;
