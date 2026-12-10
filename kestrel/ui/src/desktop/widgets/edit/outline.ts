import St from 'gi://St';

import type { Board, Rect } from '../desktop/grid.js';
import { CORNERS, scaleFactor } from '../core/sizes.js';

/** The dashed outline of where a dragged widget will land. */
export class DropOutline {
  readonly actor = new St.DrawingArea({ style_class: 'kestrel-widgets-outline', visible: false, reactive: false });

  constructor() {
    this.actor.connect('repaint', () => {
      const cr = this.actor.get_context();
      const [width, height] = this.actor.get_surface_size();
      const { red, green, blue } = this.actor.get_theme_node().get_foreground_color();
      const scale = scaleFactor();
      const line = 2 * scale;
      const radius = CORNERS * scale - line / 2;
      const [x, y, w, h] = [line / 2, line / 2, width - line, height - line];
      cr.setSourceRGBA(red / 255, green / 255, blue / 255, 0.5);
      cr.setLineWidth(line);
      cr.setDash([7 * scale, 6 * scale], 0);
      cr.newSubPath();
      cr.arc(x + w - radius, y + radius, radius, -Math.PI / 2, 0);
      cr.arc(x + w - radius, y + h - radius, radius, 0, Math.PI / 2);
      cr.arc(x + radius, y + h - radius, radius, Math.PI / 2, Math.PI);
      cr.arc(x + radius, y + radius, radius, Math.PI, 1.5 * Math.PI);
      cr.closePath();
      cr.stroke();
      cr.$dispose();
    });
  }

  show(rect: Rect | null): void {
    this.actor.visible = !!rect;
    if (!rect) return;
    this.actor.set_position(rect.x, rect.y);
    this.actor.set_size(rect.width, rect.height);
  }
}

/** Faint outlines of every size a widget can be resized to, while its knob is dragged. */
export class SnapGhosts {
  readonly actor = new St.Widget({ reactive: false });
  private readonly stretched = new St.Widget({ style_class: 'kestrel-widgets-stretch', visible: false });

  show(rects: readonly Rect[]): void {
    for (const child of this.actor.get_children()) if (child !== this.stretched) child.destroy();
    for (const { x, y, width, height } of rects) this.actor.insert_child_below(new St.Widget({ style_class: 'kestrel-widgets-ghost', x, y, width, height }), null);
    if (!rects.length) this.stretched.hide();
  }

  /** Follows the pointer while a widget is being resized, between the smallest and largest size it can take. */
  stretch({ x, y, width, height }: Rect): void {
    if (!this.stretched.get_parent()) this.actor.add_child(this.stretched);
    this.stretched.set({ x, y, width, height, visible: true });
  }
}

/** Dots where the grid's cells meet, so people see where widgets snap. */
export function gridDots(boards: readonly Board[]): St.DrawingArea {
  const dots = new St.DrawingArea({ style_class: 'kestrel-widgets-dots', reactive: false, width: global.stage.width, height: global.stage.height });
  dots.connect('repaint', () => {
    const cr = dots.get_context();
    const { red, green, blue } = dots.get_theme_node().get_foreground_color();
    const scale = scaleFactor();
    cr.setSourceRGBA(red / 255, green / 255, blue / 255, 0.22);
    for (const board of boards) {
      const first = board.rectOf({ column: 0, row: 0 }, 'small');
      const next = board.columns > 1 ? board.rectOf({ column: 1, row: 0 }, 'small') : null;
      const pitch = next ? Math.abs(next.x - first.x) : first.width + 16 * scale;
      const gap = pitch - first.width;
      const left = Math.min(first.x, board.rectOf({ column: board.columns - 1, row: 0 }, 'small').x) - gap / 2;
      for (let column = 0; column <= board.columns; column++)
        for (let row = 0; row <= board.rows; row++) {
          cr.arc(left + column * pitch, first.y - gap / 2 + row * pitch, 1.4 * scale, 0, 2 * Math.PI);
          cr.fill();
        }
    }
    cr.$dispose();
  });
  return dots;
}
