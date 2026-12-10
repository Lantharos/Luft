import Cairo from 'cairo';
import type Gio from 'gi://Gio';
import St from 'gi://St';

import type { DesktopObject } from '../sources/entry.js';
import { roundedRect } from '../../../shared/display/rounded.js';
import { drawingArea, FOLDED, line, mix, PAPER, SHADE, surface, type Rgb } from './paper.js';

type Draw = (cr: Cairo.Context, s: number, tint: Rgb) => void;

const BLACK: Rgb = [0, 0, 0];

const folder: Draw = (cr, s, tint) => {
  const front = mix(PAPER, tint, 0.55);
  const back = mix(front, BLACK, 0.14);
  const [x0, x1, tabTop, top, tabEnd, bottom, r] = [0.08 * s + 0.5, 0.92 * s - 0.5, 0.12 * s + 0.5, 0.21 * s, 0.38 * s, 0.86 * s, 0.05 * s];
  cr.newPath();
  cr.moveTo(x0, tabTop + r);
  cr.arc(x0 + r, tabTop + r, r, Math.PI, Math.PI * 1.5);
  cr.lineTo(tabEnd, tabTop);
  cr.lineTo(tabEnd + 0.06 * s, top);
  cr.arc(x1 - r, top + r, r, -Math.PI / 2, 0);
  cr.arc(x1 - r, bottom - r, r, 0, Math.PI / 2);
  cr.arc(x0 + r, bottom - r, r, Math.PI / 2, Math.PI);
  cr.closePath();
  surface(cr, back);
  roundedRect(cr, 0.15 * s + 0.5, 0.27 * s + 0.5, 0.7 * s - 1, 0.4 * s, 0.03 * s);
  surface(cr, PAPER);
  roundedRect(cr, 0.06 * s + 0.5, 0.37 * s + 0.5, 0.88 * s - 1, 0.53 * s - 1, 0.07 * s);
  surface(cr, front);
};

const home: Draw = (cr, s, tint) => {
  roundedRect(cr, 0.18 * s + 0.5, 0.44 * s + 0.5, 0.64 * s - 1, 0.48 * s - 1, 0.05 * s);
  surface(cr, PAPER);
  cr.newPath();
  cr.moveTo(0.5 * s, 0.1 * s + 0.5);
  cr.lineTo(0.93 * s - 0.5, 0.5 * s);
  cr.lineTo(0.07 * s + 0.5, 0.5 * s);
  cr.closePath();
  cr.setLineJoin(Cairo.LineJoin.ROUND);
  surface(cr, FOLDED);
  cr.newPath();
  cr.moveTo(0.41 * s + 0.5, 0.92 * s - 0.5);
  cr.lineTo(0.41 * s + 0.5, 0.7 * s);
  cr.arc(0.5 * s, 0.7 * s, 0.09 * s - 0.5, Math.PI, 0);
  cr.lineTo(0.59 * s - 0.5, 0.92 * s - 0.5);
  cr.closePath();
  surface(cr, mix(tint, PAPER, 0.15));
};

function sheet(cr: Cairo.Context, s: number, x: number, y: number, angle: number): void {
  cr.save();
  cr.translate(x * s, y * s);
  cr.rotate(angle);
  roundedRect(cr, -0.11 * s, -0.13 * s, 0.22 * s, 0.26 * s, 0.02 * s);
  surface(cr, PAPER);
  cr.restore();
}

const trash = (full: boolean): Draw => (cr, s) => {
  if (full) {
    sheet(cr, s, 0.4, 0.24, -0.25);
    sheet(cr, s, 0.6, 0.22, 0.2);
  }
  const r = 0.06 * s;
  cr.newPath();
  cr.moveTo(0.21 * s + 0.5, 0.3 * s);
  cr.lineTo(0.79 * s - 0.5, 0.3 * s);
  cr.lineTo(0.73 * s, 0.92 * s - r);
  cr.arc(0.73 * s - r, 0.92 * s - r - 0.5, r, 0, Math.PI / 2);
  cr.lineTo(0.27 * s + r, 0.92 * s - 0.5);
  cr.arc(0.27 * s + r, 0.92 * s - r - 0.5, r, Math.PI / 2, Math.PI);
  cr.closePath();
  surface(cr, PAPER);
  for (const x of [0.4, 0.5, 0.6]) line(cr, [[x * s + 0.5, 0.42 * s], [x * s + 0.5, 0.82 * s]], 0.13);
  if (full) {
    roundedRect(cr, 0.16 * s + 0.5, 0.27 * s + 0.5, 0.68 * s - 1, 0.07 * s, 0.03 * s);
    surface(cr, FOLDED);
    return;
  }
  roundedRect(cr, 0.4 * s + 0.5, 0.13 * s + 0.5, 0.2 * s - 1, 0.1 * s, 0.03 * s);
  surface(cr, SHADE);
  roundedRect(cr, 0.14 * s + 0.5, 0.2 * s + 0.5, 0.72 * s - 1, 0.1 * s, 0.035 * s);
  surface(cr, FOLDED);
};

const disk: Draw = (cr, s, tint) => {
  roundedRect(cr, 0.08 * s + 0.5, 0.22 * s + 0.5, 0.84 * s - 1, 0.56 * s - 1, 0.09 * s);
  surface(cr, FOLDED);
  roundedRect(cr, 0.08 * s + 0.5, 0.22 * s + 0.5, 0.84 * s - 1, 0.38 * s, 0.09 * s);
  surface(cr, PAPER);
  for (const x of [0.17, 0.83]) {
    cr.newPath();
    cr.arc(x * s, 0.32 * s, 0.022 * s, 0, Math.PI * 2);
    cr.setSourceRGBA(0, 0, 0, 0.18);
    cr.fill();
  }
  cr.newPath();
  cr.arc(0.79 * s, 0.69 * s, 0.028 * s, 0, Math.PI * 2);
  cr.setSourceRGB(...tint);
  cr.fill();
};

const usb: Draw = (cr, s, tint) => {
  roundedRect(cr, 0.37 * s + 0.5, 0.08 * s + 0.5, 0.26 * s - 1, 0.3 * s, 0.02 * s);
  surface(cr, SHADE);
  for (const x of [0.42, 0.53]) {
    roundedRect(cr, x * s, 0.15 * s, 0.05 * s, 0.07 * s, 0.01 * s);
    cr.setSourceRGBA(0, 0, 0, 0.3);
    cr.fill();
  }
  roundedRect(cr, 0.29 * s + 0.5, 0.33 * s + 0.5, 0.42 * s - 1, 0.6 * s - 1, 0.09 * s);
  surface(cr, PAPER);
  roundedRect(cr, 0.29 * s + 0.5, 0.74 * s, 0.42 * s - 1, 0.19 * s - 0.5, 0.09 * s);
  surface(cr, FOLDED);
  cr.newPath();
  cr.arc(0.5 * s, 0.55 * s, 0.03 * s, 0, Math.PI * 2);
  cr.setSourceRGB(...tint);
  cr.fill();
};

const disc: Draw = (cr, s) => {
  cr.newPath();
  cr.arc(0.5 * s, 0.5 * s, 0.42 * s, 0, Math.PI * 2);
  surface(cr, PAPER);
  cr.newPath();
  cr.arc(0.5 * s, 0.5 * s, 0.17 * s, 0, Math.PI * 2);
  surface(cr, FOLDED);
  cr.newPath();
  cr.arc(0.5 * s, 0.5 * s, 0.06 * s, 0, Math.PI * 2);
  cr.setOperator(Cairo.Operator.CLEAR);
  cr.fill();
  cr.setOperator(Cairo.Operator.OVER);
  cr.arc(0.5 * s, 0.5 * s, 0.06 * s, 0, Math.PI * 2);
  cr.setSourceRGBA(0, 0, 0, 0.16);
  cr.stroke();
};

const network: Draw = (cr, s, tint) => {
  const [cx, cy, r] = [0.5 * s, 0.44 * s, 0.36 * s];
  roundedRect(cr, 0.3 * s + 0.5, 0.86 * s + 0.5, 0.4 * s - 1, 0.07 * s, 0.03 * s);
  surface(cr, FOLDED);
  line(cr, [[cx, cy + r], [cx, 0.86 * s]], 0.25);
  cr.newPath();
  cr.arc(cx, cy, r, 0, Math.PI * 2);
  surface(cr, PAPER);
  cr.save();
  cr.translate(cx, cy);
  cr.scale(0.45, 1);
  cr.newPath();
  cr.arc(0, 0, r, 0, Math.PI * 2);
  cr.restore();
  cr.setSourceRGBA(tint[0], tint[1], tint[2], 0.7);
  cr.stroke();
  line(cr, [[cx - r, cy], [cx + r, cy]], 0.18);
  for (const offset of [-0.5, 0.5]) {
    const y = cy + offset * r;
    const half = Math.sqrt(1 - offset * offset) * r;
    line(cr, [[cx - half, y], [cx + half, y]], 0.12);
  }
};

const DRAWN: Record<DesktopObject, Draw> = {
  folder, home, 'trash': trash(false), 'trash-full': trash(true), disk, usb, disc, network,
};

const MARK_SHARE = 0.3;
const MARK_CENTRE = 0.64;

export function desktopObject(object: DesktopObject, size: number, tint: string | null, mark: Gio.Icon | null): St.Widget {
  const looks = tint ? ` kestrel-desktop-look-${tint}` : '';
  const art = new St.Widget({ width: size, height: size });
  art.add_child(drawingArea(size, `kestrel-desktop-object${looks}`, DRAWN[object]));
  if (mark) {
    const glyph = size - 2 * Math.round(size * (1 - MARK_SHARE) / 2);
    art.add_child(new St.Icon({
      style_class: `kestrel-desktop-mark${looks}`, gicon: mark, icon_size: glyph,
      x: (size - glyph) / 2, y: Math.round(size * MARK_CENTRE - glyph / 2),
    }));
  }
  return art;
}
