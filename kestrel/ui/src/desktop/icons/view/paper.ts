import type Cairo from 'cairo';
import type Cogl from 'gi://Cogl';
import St from 'gi://St';

export type Rgb = [number, number, number];

export const PAPER: Rgb = [0.984, 0.98, 0.965];
export const FOLDED: Rgb = [0.89, 0.875, 0.85];
export const SHADE: Rgb = [0.8, 0.785, 0.76];
const EDGE = 0.16;

export const tintOf = (color: Cogl.Color): Rgb => [color.red / 255, color.green / 255, color.blue / 255];
export const mix = (a: Rgb, b: Rgb, share: number): Rgb => a.map((value, channel) => value + (b[channel] - value) * share) as Rgb;

export function roundedRect(cr: Cairo.Context, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  cr.newSubPath();
  cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
  cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
  cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
  cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  cr.closePath();
}

export function surface(cr: Cairo.Context, color: Rgb, edge = EDGE): void {
  cr.setSourceRGB(...color);
  cr.fillPreserve();
  cr.setSourceRGBA(0, 0, 0, edge);
  cr.stroke();
}

export function line(cr: Cairo.Context, points: [number, number][], alpha = EDGE): void {
  cr.newPath();
  points.forEach(([x, y], index) => index ? cr.lineTo(x, y) : cr.moveTo(x, y));
  cr.setSourceRGBA(0, 0, 0, alpha);
  cr.stroke();
}

export function drawingArea(size: number, styleClass: string, draw: (cr: Cairo.Context, size: number, tint: Rgb) => void): St.DrawingArea {
  const area = new St.DrawingArea({ style_class: styleClass, width: size, height: size });
  area.connect('repaint', () => {
    const cr = area.get_context();
    cr.setLineWidth(1);
    draw(cr, size, tintOf(area.get_theme_node().get_foreground_color()));
    cr.$dispose();
  });
  return area;
}
