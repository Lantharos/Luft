import type Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { toggleStyleClass } from '../../shared/widgets/styleClass.js';

export const PILL = 999;
const THEMED_PROPERTIES = [
  ['-kestrel-glass-dim', 'bright-dim'],
  ['-kestrel-glass-lift', 'dark-lift'],
  ['-kestrel-glass-saturation', 'saturation'],
] as const;
const SELECTION_STATES = ['hover', 'focus', 'active', 'selected', 'checked'];

interface Backdrop {
  actor: St.Widget;
  effect: Shell.BlurEffect;
  corners: number;
}

export type GlassKind = 'taskbar' | 'surfaces' | 'windows' | 'see-through' | 'widgets' | 'desktop-widgets';

const LUCA_RADIUS = 30;
const NIKO_RADIUS = 60;

const surfaces = new Set<Backdrop>();
const cornered = new Set<Backdrop>();
const backdrops = new Map<Shell.BlurEffect, GlassKind>();
const styles: Record<GlassKind, Shell.BlurStyle> = {
  taskbar: Shell.BlurStyle.LUCA,
  surfaces: Shell.BlurStyle.LUCA,
  windows: Shell.BlurStyle.LUCA,
  'see-through': Shell.BlurStyle.LUCA,
  widgets: Shell.BlurStyle.LUCA,
  'desktop-widgets': Shell.BlurStyle.LUCA,
};
let solid = false;
let square = false;
let rinaFrost = 0;

function makeSolid({ actor, effect, corners }: Backdrop, enabled: boolean): void {
  effect.enabled = !enabled;
  for (const name of ['kestrel-solid', `kestrel-solid-${corners}`])
    toggleStyleClass(actor, name, enabled);
}

export function setSolidSurfaces(enabled: boolean): void {
  if (solid === enabled) return;
  solid = enabled;
  for (const surface of surfaces) makeSolid(surface, enabled);
}

function followCorners({ actor, effect, corners }: Backdrop): void {
  effect.set_property('corner-radius', square ? 0 : corners);
  toggleStyleClass(actor, 'kestrel-square-surface', square);
}

export function setSquareSurfaces(enabled: boolean): void {
  if (square === enabled) return;
  square = enabled;
  for (const surface of [...surfaces, ...cornered]) followCorners(surface);
}

export function cornerRadius(radius: number): number {
  return square ? 0 : radius;
}

export function followWindowCorners(actor: St.Widget, effect: Shell.BlurEffect, corners: number): void {
  const backdrop = { actor, effect, corners };
  cornered.add(backdrop);
  if (square) followCorners(backdrop);
  actor.connect('destroy', () => cornered.delete(backdrop));
}

function followTheme(actor: St.Widget, effect: Shell.BlurEffect): void {
  actor.connect('style-changed', () => {
    const node = actor.get_theme_node();
    for (const [property, name] of THEMED_PROPERTIES) {
      const [found, value] = node.lookup_double(property, true);
      if (found) effect.set_property(name, value);
    }
  });
}

const RADII: Partial<Record<Shell.BlurStyle, number>> = {
  [Shell.BlurStyle.NIKO]: NIKO_RADIUS,
  [Shell.BlurStyle.NIKO_WALLPAPER]: NIKO_RADIUS,
};

function blurRadius(kind: GlassKind): number {
  return (RADII[styles[kind]] ?? LUCA_RADIUS) * St.ThemeContext.get_for_stage(global.stage).scale_factor;
}

function applyStyle(effect: Shell.BlurEffect, kind: GlassKind): void {
  effect.style = styles[kind];
  effect.radius = blurRadius(kind);
  effect.frost = rinaFrost;
}

export function setRinaFrost(value: number): void {
  rinaFrost = value;
  global.compositor.set_rina_frost(value);
  for (const effect of backdrops.keys()) effect.frost = rinaFrost;
}

export function setGlassStyle(kind: GlassKind, style: Shell.BlurStyle): void {
  styles[kind] = style;
  for (const [effect, effectKind] of backdrops)
    if (effectKind === kind) applyStyle(effect, kind);
}

export function repaintWallpaperGlass(): void {
  for (const effect of backdrops.keys())
    if (effect.style !== Shell.BlurStyle.LUCA) effect.queue_repaint();
}

export function blurBackdrop(actor: St.Widget, corners: number, kind: GlassKind = 'surfaces'): Shell.BlurEffect {
  const theme = St.ThemeContext.get_for_stage(global.stage);
  const effect = new Shell.BlurEffect({ mode: Shell.BlurMode.BACKGROUND, brightness: 1 });
  applyStyle(effect, kind);
  backdrops.set(effect, kind);
  effect.set_property('corner-radius', corners);
  followTheme(actor, effect);
  actor.add_effect_with_name('backdrop', effect);
  const changed = theme.connect('notify::scale-factor', () => {
    effect.radius = blurRadius(kind);
  });
  actor.connect('destroy', () => {
    theme.disconnect(changed);
    backdrops.delete(effect);
  });
  return effect;
}

export function blurSurface(actor: St.Widget, corners = 24, kind: GlassKind = 'surfaces'): void {
  const surface = { actor, effect: blurBackdrop(actor, corners, kind), corners };
  surfaces.add(surface);
  if (solid) makeSolid(surface, true);
  if (square) followCorners(surface);
  actor.connect('destroy', () => surfaces.delete(surface));
}

export function glassControl(surface: St.Widget, control: St.Widget): void {
  (surface.get_effect('backdrop') as Shell.BlurEffect).add_lens(control);
}

export function styleSurface(actor: St.Widget, corners = 24): void {
  actor.add_style_class_name('kestrel-glass');
  actor.add_style_class_name(`kestrel-glass-radius-${corners}`);
  blurSurface(actor, corners);
}

export function freezeSelection(root: Clutter.Actor): () => void {
  const visit = (actor: Clutter.Actor, freeze: boolean) => {
    if (actor instanceof St.Widget) {
      if (freeze && SELECTION_STATES.some(state => actor.has_style_pseudo_class(state)))
        actor.add_style_class_name('kestrel-closing-selection');
      else if (!freeze)
        actor.remove_style_class_name('kestrel-closing-selection');
    }
    for (const child of actor.get_children()) visit(child, freeze);
  };
  const visitContents = (freeze: boolean) => root.get_children().forEach(child => visit(child, freeze));
  visitContents(true);
  return () => visitContents(false);
}
