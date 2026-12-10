import type Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { fromHex, seedFromColor, type Seed } from '../color.js';
import { glyphNames } from './glyphs.js';
import { paints, type IconStyle, type Paint, type PaintedStyle } from './paint.js';

export interface IconApp {
  get_id(): string | null;
  get_icon(): Gio.Icon | null;
}

const textureCache = St.TextureCache.get_default();
const appSystem = Shell.AppSystem.get_default();
const FALLBACK = new Gio.ThemedIcon({ name: 'application-x-executable' });
const RESTYLE_BATCH = 12;

const color = (hex: string) => Cogl.Color.from_string(hex)[1];

export function sourceIcon(app: IconApp): Gio.Icon {
  const id = app.get_id();
  return (id ? appSystem.lookup_app(id)?.get_icon() : null) ?? app.get_icon() ?? FALLBACK;
}

export function styledIcon(app: IconApp, paint: Paint, square = false): St.StyledIcon {
  const source = sourceIcon(app);
  return new St.StyledIcon({
    source, glyph_names: glyphNames(app.get_id(), source),
    plate: color(paint.plate), ink: color(paint.ink), shade: color(paint.shade), rim: paint.rim, bare: paint.bare,
    ...square && !paint.bare ? { corner: 0 } : {},
  });
}

function layeredIcon(app: IconApp, square: boolean): St.StyledIcon {
  const source = sourceIcon(app);
  return new St.StyledIcon({ source, glyph_names: glyphNames(app.get_id(), source), layers: true, ...square ? { corner: 0 } : {} });
}

function showGlass(icon: St.Icon, paint: Paint | null): void {
  const glass = icon.get_effect('glass-icon') as Shell.GlassIcon | null;
  if (!paint) {
    if (glass) icon.remove_effect(glass);
    return;
  }
  const effect = glass ?? new Shell.GlassIcon();
  effect.plate = color(paint.plate);
  effect.ink = color(paint.ink);
  effect.shade = color(paint.shade);
  effect.corner = (icon.gicon as St.StyledIcon).corner;
  if (!glass) icon.add_effect_with_name('glass-icon', effect);
}

class AppIcons {
  private readonly settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });
  private readonly bound = new Map<St.Icon, IconApp>();
  private readonly taskbarFills = new Map<St.Icon, number>();
  private readonly hidden = new Set<St.Icon>();
  private readonly listeners = new Set<() => void>();
  private accent: { seed: Seed; dark: boolean; taskbarDark: boolean } | null = null;
  private restyleId = 0;
  style = this.settings.get_string('app-icon-style') as IconStyle;
  private square = !this.settings.get_boolean('rounded-window-corners');
  paints: Record<PaintedStyle, Paint> | null = null;
  taskbarPaints: Record<PaintedStyle, Paint> | null = null;

  constructor() {
    this.settings.connect('changed::app-icon-style', () => this.refresh());
    this.settings.connect('changed::app-icon-tint', () => this.refresh());
    this.settings.connect('changed::rounded-window-corners', () => this.refresh());
    appSystem.connect('installed-changed', () => {
      for (const icon of this.bound.keys()) this.show(icon);
    });
  }

  setAccent(seed: Seed, dark: boolean, taskbarDark: boolean): void {
    this.accent = { seed, dark, taskbarDark };
    this.refresh();
  }

  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private paintOf(paints = this.paints): Paint | null {
    return this.style === 'default' ? null : paints?.[this.style] ?? null;
  }

  gicon(app: IconApp, paint = this.paintOf(), fill = 1): Gio.Icon {
    if (!paint) return new St.FittedIcon({ source: sourceIcon(app), fill });
    return styledIcon(app, paint, this.square);
  }

  get gustPaint(): Paint | null {
    return this.paintOf(this.taskbarPaints);
  }

  paintFor(icon: St.Icon): Paint | null {
    return this.paintOf(this.taskbarFills.has(icon) ? this.taskbarPaints : this.paints);
  }

  private show(icon: St.Icon): void {
    const paint = this.paintFor(icon);
    const glass = this.style === 'clear' ? paint : null;
    icon.gicon = glass ? layeredIcon(this.bound.get(icon)!, this.square) : this.gicon(this.bound.get(icon)!, paint, this.taskbarFills.get(icon));
    showGlass(icon, glass);
  }

  /** An app's icon drawn in a style, whichever style is chosen, to show what the style looks like. */
  sample(app: IconApp, style: IconStyle, size: number): St.Icon {
    const icon = new St.Icon({ icon_size: size, fallback_icon_name: 'application-x-executable' });
    const paint = style === 'default' ? null : this.paints?.[style] ?? null;
    const glass = style === 'clear' ? paint : null;
    icon.gicon = glass ? layeredIcon(app, this.square) : this.gicon(app, paint);
    showGlass(icon, glass);
    return icon;
  }

  fit(icon: St.Icon, fill: number): void {
    if (this.taskbarFills.get(icon) === fill) return;
    this.taskbarFills.set(icon, fill);
    this.show(icon);
  }

  bind(icon: St.Icon, app: IconApp, fill?: number): void {
    this.bound.set(icon, app);
    if (fill !== undefined) this.taskbarFills.set(icon, fill);
    this.show(icon);
    if (icon.gicon instanceof St.StyledIcon && !icon.mapped) this.restyleHidden(icon);
    const iconChanged = app instanceof Shell.App ? app.connect('notify::icon', () => this.show(icon)) : 0;
    icon.connect('destroy', () => {
      this.bound.delete(icon);
      this.taskbarFills.delete(icon);
      this.hidden.delete(icon);
      if (iconChanged) (app as Shell.App).disconnect(iconChanged);
    });
  }

  private refresh(): void {
    const style = this.settings.get_string('app-icon-style') as IconStyle;
    const tint = this.settings.get_string('app-icon-tint');
    const seed = tint ? seedFromColor(fromHex(tint)) : this.accent?.seed;
    const dark = this.accent?.dark ?? true;
    const taskbarDark = this.accent?.taskbarDark ?? true;
    const painted = seed ? paints(seed, dark) : null;
    const taskbarPainted = seed ? paints(seed, taskbarDark) : null;
    const square = !this.settings.get_boolean('rounded-window-corners');
    if (style === this.style && square === this.square && JSON.stringify([painted, taskbarPainted]) === JSON.stringify([this.paints, this.taskbarPaints])) return;
    const restyle = style !== this.style || square !== this.square || style !== 'default';
    this.style = style;
    this.square = square;
    this.paints = painted;
    this.taskbarPaints = taskbarPainted;
    for (const listener of this.listeners) listener();
    if (!restyle) return;
    textureCache.evict_styled_icons();
    for (const icon of this.bound.keys()) {
      if (icon.mapped) this.show(icon);
      else this.restyleHidden(icon);
    }
  }

  private restyleHidden(icon: St.Icon): void {
    this.hidden.add(icon);
    this.restyleId ||= GLib.idle_add(GLib.PRIORITY_LOW, () => {
      const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
      for (const icon of [...this.hidden].slice(0, RESTYLE_BATCH)) {
        this.hidden.delete(icon);
        this.show(icon);
        if (icon.gicon instanceof St.StyledIcon && !icon.mapped)
          textureCache.load_gicon(null, icon.gicon, icon.icon_size, scale, 1);
      }
      if (this.hidden.size) return GLib.SOURCE_CONTINUE;
      this.restyleId = 0;
      return GLib.SOURCE_REMOVE;
    });
  }
}

export const appIcons = new AppIcons();

export function appIcon(app: IconApp, size: number, params: Partial<St.Icon.ConstructorProps> = {}): St.Icon {
  const icon = new St.Icon({ icon_size: size, fallback_icon_name: 'application-x-executable', ...params });
  appIcons.bind(icon, app);
  return icon;
}

export function taskbarAppIcon(app: IconApp, size: number, fill: number): St.Icon {
  const icon = new St.Icon({ icon_size: size, fallback_icon_name: 'application-x-executable' });
  appIcons.bind(icon, app, fill);
  return icon;
}

export function sourceApp(source: { policy?: { id?: string } }): Shell.App | null {
  return Shell.AppSystem.get_default().lookup_app(`${source.policy?.id}.desktop`);
}

export function windowIcon(app: Shell.App, window: Meta.Window, size: number): Clutter.Actor {
  return appIcons.style === 'default' && app.is_window_backed() ? app.create_window_icon_texture(window, size) : appIcon(app, size);
}
