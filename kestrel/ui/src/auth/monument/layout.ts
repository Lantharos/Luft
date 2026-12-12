import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';

import { fromHex } from '../../appearance/color.js';
import { shares, type Part, type Places } from '../lockScreen/look/places.js';
import { anchored, clearOf, largestFitting, type Rect } from './arrangement.js';
import { FACES, type Face } from './faces.js';

const AWAKE_SCALE = 0.5;
const DATE_GAP = 22;
const PART_GAP = 32;
const WIDGETS_RISE = 18;
const SIDE_WIDTH = 340;
const SIDE_LIFT = 28;
const CONTROLS_MARGIN = 28;
const KEYBOARD_CLEARANCE = 24;
const SIGN_IN_WIDTH = 300;
const SIGN_IN_HEIGHT = 250;
const SMALLEST_CLOCK = 40;
const LARGE_DISPLAY = 1300;
const MARGIN = 56;
const LARGE_MARGIN = 88;
const ASLEEP_DROP = 40;
const DATE_ALPHA = 0.85;

const DEFAULT_PLACES: Places = { clock: 'top-center', widgets: 'middle-center', signIn: 'bottom-center' };

interface MonumentParts {
  time: St.Label;
  date: St.Label;
  widgets: Clutter.Actor;
  auth: Clutter.Actor;
  side: Clutter.Actor;
  controls: Clutter.Actor;
  widestTimes: () => string[];
  signInShown: boolean;
}

interface Placement {
  timeScale: number;
  dateLift: number;
  drop: number;
}

const box = ({ x, y, width, height }: Rect) =>
  new Clutter.ActorBox({ x1: Math.round(x), y1: Math.round(y), x2: Math.round(x + width), y2: Math.round(y + height) });

function place(actor: Clutter.Actor, x: number, y: number): void {
  const [, , width, height] = actor.get_preferred_size();
  actor.allocate(box({ x, y, width, height }));
}

export class MonumentLayout extends Clutter.LayoutManager {
  static {
    GObject.registerClass(this);
  }

  private placement: Placement = { timeScale: 1, dateLift: 0, drop: 0 };
  private progress = 0;
  private keyboard = 0;
  private clockSize = 0;
  private shownSize = 0;
  private shownFace: Face = FACES.monument;
  private styling: Face = FACES.monument;
  private color = '';
  private below = false;
  private size = 1;
  private places: Places = DEFAULT_PLACES;
  private spots: Partial<Record<Part, Rect>> = {};
  private readonly outlines = new Map<Part, { actor: Clutter.Actor; outset: number }>();
  private spaceArea: Rect = { x: 0, y: 0, width: 0, height: 0 };

  constructor(private readonly parts: MonumentParts) {
    super();
  }

  set keyboardHeight(height: number) {
    if (this.keyboard === height) return;
    this.keyboard = height;
    this.layout_changed();
  }

  /** Lays `actor` out around `part`, `outset` pixels outside it, in the same pass the part moves in. */
  outline(part: Part, actor: Clutter.Actor, outset: number): void {
    this.outlines.set(part, { actor, outset });
    this.layout_changed();
  }

  /** Where each part sits, in the monument's own coordinates. */
  spotOf(part: Part): Rect | null {
    return this.spots[part] ?? null;
  }

  /** The room parts are placed in, inside the screen's margins. */
  get area(): Rect {
    return this.spaceArea;
  }

  paint(face: Face, color: string, below: boolean, places: Places, size: number): void {
    if (face === this.styling && color === this.color && below === this.below && places === this.places && size === this.size) return;
    if (face !== this.styling || color !== this.color) this.clockSize = 0;
    this.styling = face;
    this.color = color;
    this.below = below;
    this.places = places;
    this.size = size;
    const [red, green, blue] = fromHex(color);
    this.parts.date.style = `color: rgba(${red}, ${green}, ${blue}, ${DATE_ALPHA});`;
    this.layout_changed();
  }

  vfunc_get_preferred_width(): [number, number] {
    return [0, 0];
  }

  vfunc_get_preferred_height(): [number, number] {
    return [0, 0];
  }

  vfunc_allocate(_container: Clutter.Actor, allocation: Clutter.ActorBox): void {
    const [width, height] = allocation.get_size();
    const { widgets, auth, side, controls } = this.parts;
    const { scaleFactor } = St.ThemeContext.get_for_stage(global.stage);
    const margin = (height / scaleFactor >= LARGE_DISPLAY ? LARGE_MARGIN : MARGIN) * scaleFactor;
    const gap = PART_GAP * scaleFactor;
    const area = { x: margin, y: margin, width: width - 2 * margin, height: height - 2 * margin };
    this.spaceArea = area;
    const sideWidth = SIDE_WIDTH * scaleFactor;
    const reservedTop = area.y + area.height / 3;
    const [, , sideNatural, sideHeight] = side.get_preferred_size();
    const sideBottom = height - margin - SIDE_LIFT * scaleFactor;
    const shownSide = Math.min(sideHeight, sideBottom - reservedTop);
    const beside = area.width - 2 * (sideWidth + gap) >= SIGN_IN_WIDTH * scaleFactor;
    const reservedFrom = beside ? reservedTop : sideBottom - shownSide;
    const reserved = beside || shownSide ? [{ x: width - margin - sideWidth, y: reservedFrom, width: sideWidth + margin, height: height - reservedFrom }] : [];

    const [, , authWidth, authHeight] = auth.get_preferred_size();
    const signInSize = { width: Math.max(authWidth, SIGN_IN_WIDTH * scaleFactor), height: Math.max(authHeight, SIGN_IN_HEIGHT * scaleFactor) };
    const signIn = clearOf(anchored(this.places.signIn, signInSize.width, signInSize.height, area), reserved, area, gap);
    const [, , widgetsWidth, widgetsHeight] = widgets.get_preferred_size();
    const widgetsSpot = clearOf(anchored(this.places.widgets, widgetsWidth, widgetsHeight, area), [...reserved, signIn], area, gap);
    const taken = [...reserved, signIn, ...widgetsHeight ? [widgetsSpot] : []].map(rect => ({
      x: rect.x - gap, y: rect.y - gap, width: rect.width + 2 * gap, height: rect.height + 2 * gap,
    }));

    this.spots = { signIn, widgets: widgetsSpot, clock: this.placeClock(area, taken, scaleFactor) };
    place(widgets, widgetsSpot.x, widgetsSpot.y);
    this.placeSignIn(signIn, authWidth, authHeight, height, scaleFactor);

    side.allocate(box({ x: width - margin - sideNatural, y: sideBottom - shownSide, width: sideNatural, height: shownSide }));

    const [, , controlsWidth, controlsHeight] = controls.get_preferred_size();
    const controlsMargin = CONTROLS_MARGIN * scaleFactor;
    place(controls, width - controlsMargin - controlsWidth, height - controlsMargin - controlsHeight);

    for (const [part, { actor, outset }] of this.outlines) {
      const { x, y, width: spotWidth, height: spotHeight } = this.spots[part]!;
      const around = outset * scaleFactor;
      actor.allocate(box({ x: x - around, y: y - around, width: spotWidth + 2 * around, height: spotHeight + 2 * around }));
    }

    this.show(this.progress);
  }

  private placeSignIn(spot: Rect, authWidth: number, authHeight: number, height: number, scaleFactor: number): void {
    const [across, down] = shares(this.places.signIn);
    const lowest = height - this.keyboard - KEYBOARD_CLEARANCE * scaleFactor - authHeight;
    const y = spot.y + (spot.height - authHeight) * down;
    place(this.parts.auth, spot.x + (spot.width - authWidth) * across, this.keyboard ? Math.min(y, lowest) : y);
  }

  private placeClock(area: Rect, taken: readonly Rect[], scaleFactor: number): Rect {
    const { time, date } = this.parts;
    const face = this.styling;
    const [across, down] = shares(this.places.clock);
    const [, , dateWidth, dateHeight] = date.get_preferred_size();
    const dateGap = DATE_GAP * scaleFactor;
    const groupOf = (inkWidth: number, inkHeight: number) => anchored(this.places.clock,
      Math.max(inkWidth, dateWidth), inkHeight + dateGap + dateHeight, area);

    const most = Math.max(SMALLEST_CLOCK, Math.round(area.height / scaleFactor * face.height * this.size));
    if (this.shownSize && face === this.shownFace) {
      const ink = this.ink();
      const perSize = [ink.width / this.shownSize, ink.height / this.shownSize];
      const groupAt = (size: number) => groupOf(perSize[0] * size, perSize[1] * size);
      const fitting = largestFitting(groupAt, area, taken, SMALLEST_CLOCK, most);
      const steady = Math.abs(fitting - this.shownSize) <= 1 && largestFitting(groupAt, area, taken, SMALLEST_CLOCK, this.shownSize) === this.shownSize;
      this.sizeClock(face, steady ? this.shownSize : fitting);
    } else {
      this.sizeClock(face, most);
    }

    const ink = this.ink();
    const group = clearOf(groupOf(ink.width, ink.height), taken, area, 0);
    const [, , timeWidth, timeHeight] = time.get_preferred_size();
    const below = this.below;
    const inkTop = below ? group.y : group.y + dateHeight + dateGap;
    const shown = this.shownInk();
    const timeX = group.x + (group.width - shown.width) * across - shown.x;
    const timeY = inkTop - ink.y;
    place(time, timeX, timeY);
    place(date, group.x + (group.width - dateWidth) * across, below ? inkTop + ink.height + dateGap : group.y);
    time.set_pivot_point(timeWidth ? (shown.x + shown.width * across) / timeWidth : 0, timeHeight ? (inkTop + ink.height * down - timeY) / timeHeight : 0);

    const shrink = ink.height * (1 - AWAKE_SCALE);
    this.placement = {
      timeScale: AWAKE_SCALE,
      dateLift: below ? -(1 - down) * shrink : down * shrink,
      drop: ASLEEP_DROP * scaleFactor,
    };
    return group;
  }

  private shownInk(): Rect {
    return this.inkOf(this.unbounded());
  }

  private ink(): Rect {
    const layout = this.unbounded();
    const widest = this.parts.widestTimes().map(text => {
      layout.set_text(text, -1);
      return this.inkOf(layout);
    });
    return widest.reduce((wide, next) => (next.width > wide.width ? next : wide), widest[0] ?? { x: 0, y: 0, width: 0, height: 0 });
  }

  private inkOf(layout: Pango.Layout): Rect {
    const { x, y, width, height } = layout.get_pixel_extents()[0]!;
    const scale = this.parts.time.clutter_text.get_real_resource_scale();
    return { x: x / scale, y: y / scale, width: width / scale, height: height / scale };
  }

  private unbounded(): Pango.Layout {
    const layout = this.parts.time.clutter_text.get_layout().copy();
    layout.set_width(-1);
    layout.set_ellipsize(Pango.EllipsizeMode.NONE);
    return layout;
  }

  private sizeClock(face: Face, size: number): void {
    if (size === this.clockSize) return;
    this.clockSize = size;
    const color = this.color;
    global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
      this.parts.time.style = `font-family: "${face.family}"; font-weight: ${face.weight}; font-size: ${size}px; ` +
        `letter-spacing: ${(face.tracking * size).toFixed(2)}px;${color ? ` color: ${color};` : ''}`;
      this.shownSize = size;
      this.shownFace = face;
      return false;
    });
  }

  show(progress: number): void {
    this.progress = progress;
    const { time, date, widgets, auth, signInShown } = this.parts;
    const { timeScale, dateLift, drop } = this.placement;
    const scale = 1 + (timeScale - 1) * progress;
    time.set({ scale_x: scale, scale_y: scale });
    date.set({ translation_y: dateLift * progress, opacity: Math.round(255 * (1 - 0.15 * progress)) });
    const shown = Math.min(1, Math.max(0, progress));
    widgets.set({ opacity: Math.round(255 * (1 - shown)), translation_y: -WIDGETS_RISE * shown, visible: shown < 1 });
    if (!signInShown) auth.set({ opacity: Math.round(255 * Math.min(1, shown * 1.6)), translation_y: drop * (1 - progress), visible: shown > 0 });
  }
}
