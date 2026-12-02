import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';

import { fromHex } from '../../appearance/color.js';
import { FACES, type Face } from './faces.js';

const AWAKE_SCALE = 0.27;
const TOP_AWAKE_SCALE = 0.5;
const DATE_GAP = 22;
const AWAKE_DATE_GAP = 14;
const WIDGETS_GAP = 36;
const WIDGETS_RISE = 18;
const SIDE_LIFT = 28;
const CONTROLS_MARGIN = 28;
const KEYBOARD_CLEARANCE = 24;
const LARGE_DISPLAY = 1300;
const MARGIN = 56;
const LARGE_MARGIN = 88;
const TOP_MARGIN = 1.6;
const ASLEEP_DROP = 40;
const DATE_ALPHA = 0.85;

interface MonumentParts {
  time: St.Label;
  date: St.Label;
  widgets: Clutter.Actor;
  auth: Clutter.Actor;
  side: Clutter.Actor;
  controls: Clutter.Actor;
  widestTimes: () => string[];
}

interface Placement {
  timeScale: number;
  timeLift: number;
  dateLift: number;
  drop: number;
}

function place(actor: Clutter.Actor, x: number, y: number): void {
  const [, , width, height] = actor.get_preferred_size();
  actor.allocate(new Clutter.ActorBox({ x1: Math.round(x), y1: Math.round(y), x2: Math.round(x + width), y2: Math.round(y + height) }));
}

export class MonumentLayout extends Clutter.LayoutManager {
  static {
    GObject.registerClass(this);
  }

  private placement: Placement = { timeScale: 1, timeLift: 0, dateLift: 0, drop: 0 };
  private progress = 0;
  private keyboard = 0;
  private clockSize = 0;
  private shownSize = 0;
  private shownFace: Face = FACES.monument;
  private styling: Face = FACES.monument;
  private color = '';
  private below = false;

  constructor(private readonly parts: MonumentParts) {
    super();
  }

  set keyboardHeight(height: number) {
    if (this.keyboard === height) return;
    this.keyboard = height;
    this.layout_changed();
  }

  paint(face: Face, color: string, below: boolean): void {
    if (face === this.styling && color === this.color && below === this.below) return;
    this.styling = face;
    this.color = color;
    this.below = below;
    this.clockSize = 0;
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

  vfunc_allocate(_container: Clutter.Actor, box: Clutter.ActorBox): void {
    const [width, height] = box.get_size();
    const { time, date, widgets, auth, side, controls } = this.parts;
    const { scaleFactor } = St.ThemeContext.get_for_stage(global.stage);
    const margin = (height / scaleFactor >= LARGE_DISPLAY ? LARGE_MARGIN : MARGIN) * scaleFactor;
    const face = this.styling;
    const corner = face.composition === 'corner';
    const [, , sideWidth, sideHeight] = side.get_preferred_size();
    const room = width - 2 * margin - (corner && sideWidth ? sideWidth + margin : 0);
    this.sizeClock(face, Math.min(Math.round(height / scaleFactor * face.height), this.fittingClock(face, room / scaleFactor)));

    const [, , timeWidth] = time.get_preferred_size();
    const [, , dateWidth, dateHeight] = date.get_preferred_size();
    const [, , widgetsWidth, widgetsHeight] = widgets.get_preferred_size();
    const ink = this.ink();
    const dateGap = DATE_GAP * scaleFactor;
    const widgetsGap = widgetsHeight ? WIDGETS_GAP * scaleFactor : 0;
    const below = this.below;
    const dateY = (inkTop: number) => below ? inkTop + ink.height + dateGap : inkTop - dateGap - dateHeight;

    let inkTop: number;
    if (corner) {
      inkTop = height - margin - ink.height - (below ? dateGap + dateHeight : 0);
      place(time, margin - ink.x, inkTop - ink.y);
      place(date, margin, dateY(inkTop));
      place(widgets, margin, Math.min(inkTop, dateY(inkTop)) - widgetsGap - widgetsHeight);
    } else {
      inkTop = margin * TOP_MARGIN + (below ? 0 : dateHeight + dateGap);
      place(time, (width - timeWidth) / 2, inkTop - ink.y);
      place(date, (width - dateWidth) / 2, dateY(inkTop));
      place(widgets, (width - widgetsWidth) / 2, Math.max(inkTop + ink.height, dateY(inkTop) + dateHeight) + widgetsGap);
    }
    const timeY = inkTop - ink.y;
    const [, , , timeHeight] = time.get_preferred_size();
    time.set_pivot_point(corner ? (timeWidth ? ink.x / timeWidth : 0) : 0.5, timeHeight ? (inkTop - timeY) / timeHeight : 0);

    const timeScale = corner ? AWAKE_SCALE : TOP_AWAKE_SCALE;
    const awakeInkTop = corner ? margin : inkTop;
    const awakeDateY = corner || below ? awakeInkTop + ink.height * timeScale + AWAKE_DATE_GAP * scaleFactor : dateY(inkTop);
    this.placement = {
      timeScale,
      timeLift: awakeInkTop - inkTop,
      dateLift: awakeDateY - dateY(inkTop),
      drop: ASLEEP_DROP * scaleFactor,
    };

    const [, , authWidth, authHeight] = auth.get_preferred_size();
    const authY = height - Math.max(margin, this.keyboard + KEYBOARD_CLEARANCE * scaleFactor) - authHeight;
    place(auth, corner ? margin : (width - authWidth) / 2, authY);

    place(side, width - margin - sideWidth, height - margin - SIDE_LIFT * scaleFactor - sideHeight);

    const [, , controlsWidth, controlsHeight] = controls.get_preferred_size();
    const controlsMargin = CONTROLS_MARGIN * scaleFactor;
    place(controls, width - controlsMargin - controlsWidth, height - controlsMargin - controlsHeight);

    this.show(this.progress);
  }

  private ink(): Pango.Rectangle {
    const layout = this.parts.time.clutter_text.get_layout().copy();
    layout.set_width(-1);
    layout.set_ellipsize(Pango.EllipsizeMode.NONE);
    layout.set_text(this.parts.widestTimes()[0] ?? '', -1);
    const [ink] = layout.get_pixel_extents();
    return ink!;
  }

  private fittingClock(face: Face, room: number): number {
    if (!this.shownSize || face !== this.shownFace) return Infinity;
    const { scaleFactor } = St.ThemeContext.get_for_stage(global.stage);
    const widest = this.widestTimeWidth() / scaleFactor;
    const fitting = Math.floor(room * this.shownSize / widest);
    return widest <= room && fitting - this.shownSize <= 1 ? this.shownSize : fitting;
  }

  private widestTimeWidth(): number {
    const layout = this.parts.time.clutter_text.get_layout().copy();
    layout.set_width(-1);
    layout.set_ellipsize(Pango.EllipsizeMode.NONE);
    return Math.max(...this.parts.widestTimes().map(text => {
      layout.set_text(text, -1);
      return layout.get_pixel_size()[0];
    }));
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
    const { time, date, widgets, auth } = this.parts;
    const { timeScale, timeLift, dateLift, drop } = this.placement;
    const scale = 1 + (timeScale - 1) * progress;
    time.set({ scale_x: scale, scale_y: scale, translation_y: timeLift * progress });
    date.set({ translation_y: dateLift * progress, opacity: Math.round(255 * (1 - 0.15 * progress)) });
    const shown = Math.min(1, Math.max(0, progress));
    widgets.set({ opacity: Math.round(255 * (1 - shown)), translation_y: -WIDGETS_RISE * shown, visible: shown < 1 });
    auth.set({ opacity: Math.round(255 * Math.min(1, shown * 1.6)), translation_y: drop * (1 - progress), visible: shown > 0 });
  }
}
