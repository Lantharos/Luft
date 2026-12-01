import Clutter from 'gi://Clutter';
import type Gio from 'gi://Gio';
import St from 'gi://St';

const PAGE_WIDTH = 0.78;
const FOLD = 0.32;
const CORNER = 0.07;
const GLYPH_SHARE = 0.36;
const GLYPH_DROP = 0.1;
const PAPER: [number, number, number] = [0.984, 0.98, 0.965];
const FOLDED: [number, number, number] = [0.89, 0.875, 0.85];
const EDGE = 0.16;

function drawPage(area: St.DrawingArea): void {
  const cr = area.get_context();
  const [width, height] = area.get_surface_size();
  const page = height * PAGE_WIDTH;
  const left = Math.round((width - page) / 2) + 0.5;
  const right = left + page - 1;
  const [top, bottom] = [0.5, height - 0.5];
  const fold = page * FOLD;
  const radius = height * CORNER;
  const outline = () => {
    cr.newPath();
    cr.moveTo(left + radius, top);
    cr.lineTo(right - fold, top);
    cr.lineTo(right, top + fold);
    cr.arc(right - radius, bottom - radius, radius, 0, Math.PI / 2);
    cr.arc(left + radius, bottom - radius, radius, Math.PI / 2, Math.PI);
    cr.arc(left + radius, top + radius, radius, Math.PI, Math.PI * 1.5);
    cr.closePath();
  };
  outline();
  cr.setSourceRGB(...PAPER);
  cr.fillPreserve();
  cr.setSourceRGBA(0, 0, 0, EDGE);
  cr.setLineWidth(1);
  cr.stroke();
  cr.newPath();
  cr.moveTo(right - fold, top);
  cr.lineTo(right - fold, top + fold - radius);
  cr.arcNegative(right - fold + radius, top + fold - radius, radius, Math.PI, Math.PI / 2);
  cr.lineTo(right, top + fold);
  cr.closePath();
  cr.setSourceRGB(...FOLDED);
  cr.fillPreserve();
  cr.setSourceRGBA(0, 0, 0, EDGE);
  cr.stroke();
  cr.$dispose();
}

export function documentPage(icon: Gio.Icon, size: number): St.Widget {
  const page = new St.Widget({ layout_manager: new Clutter.BinLayout(), width: size, height: size });
  const area = new St.DrawingArea({ x_expand: true, y_expand: true });
  area.connect('repaint', () => drawPage(area));
  page.add_child(area);
  page.add_child(new St.Icon({
    style_class: 'kestrel-desktop-glyph', gicon: icon, icon_size: Math.round(size * GLYPH_SHARE),
    x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER, translation_y: Math.round(size * GLYPH_DROP),
  }));
  return page;
}
