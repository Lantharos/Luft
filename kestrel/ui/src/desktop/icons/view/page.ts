import type Cairo from 'cairo';
import type Gio from 'gi://Gio';
import St from 'gi://St';

import { drawingArea, FOLDED, PAPER, surface } from './paper.js';

const PAGE_WIDTH = 0.78;
const FOLD = 0.32;
const CORNER = 0.07;
const GLYPH_SHARE = 0.36;
const GLYPH_DROP = 0.1;

const centred = (size: number, share: number) => size - 2 * Math.round(size * (1 - share) / 2);

function drawPage(cr: Cairo.Context, size: number): void {
  const page = centred(size, PAGE_WIDTH);
  const left = (size - page) / 2 + 0.5;
  const right = left + page - 1;
  const [top, bottom] = [0.5, size - 0.5];
  const fold = page * FOLD;
  const radius = size * CORNER;
  cr.newPath();
  cr.moveTo(left + radius, top);
  cr.lineTo(right - fold, top);
  cr.lineTo(right, top + fold);
  cr.arc(right - radius, bottom - radius, radius, 0, Math.PI / 2);
  cr.arc(left + radius, bottom - radius, radius, Math.PI / 2, Math.PI);
  cr.arc(left + radius, top + radius, radius, Math.PI, Math.PI * 1.5);
  cr.closePath();
  surface(cr, PAPER);
  cr.newPath();
  cr.moveTo(right - fold, top);
  cr.lineTo(right - fold, top + fold - radius);
  cr.arcNegative(right - fold + radius, top + fold - radius, radius, Math.PI, Math.PI / 2);
  cr.lineTo(right, top + fold);
  cr.closePath();
  surface(cr, FOLDED);
}

export function documentPage(icon: Gio.Icon, size: number): St.Widget {
  const page = new St.Widget({ width: size, height: size });
  page.add_child(drawingArea(size, 'kestrel-desktop-object', drawPage));
  const glyph = centred(size, GLYPH_SHARE);
  page.add_child(new St.Icon({
    style_class: 'kestrel-desktop-glyph', gicon: icon, icon_size: glyph,
    x: (size - glyph) / 2, y: (size - glyph) / 2 + Math.round(size * GLYPH_DROP),
  }));
  return page;
}
