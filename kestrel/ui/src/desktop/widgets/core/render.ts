import type Clutter from 'gi://Clutter';

import { WidgetFrame } from './frame.js';
import type { Pace } from './pace.js';
import { pixelsOf } from './sizes.js';
import type { Material, WidgetKind, WidgetOptions, WidgetSize } from './types.js';

export interface RenderOptions {
  size: WidgetSize;
  material: Material;
  options: WidgetOptions;
  pace: Pace;
  preview?: boolean;
  onWallpaper?: boolean;
  box?: { width: number; height: number };
  save?(options: WidgetOptions): void;
  add?(kind: string, options: WidgetOptions): void;
}

/** A widget drawn into an actor of its size, for any place that shows widgets: the desktop, the picker or the lock screen. */
export interface RenderedWidget {
  readonly actor: Clutter.Actor;
  readonly frame: WidgetFrame;
  /** Settles once the widget shows what it first loads. */
  readonly loaded: Promise<void>;
}

export function renderWidget(kind: WidgetKind, { size, material, options, pace, preview = false, onWallpaper = false, box, save = () => {}, add = () => {} }: RenderOptions): RenderedWidget {
  const { width, height } = box ?? pixelsOf(size);
  const loading: Promise<unknown>[] = [];
  const content = kind.create({ size, width, height, options: { ...kind.defaults, ...options }, pace, preview, save, add, firstContent: first => loading.push(first) });
  const frame = new WidgetFrame(kind.ground, size, width, height, content, onWallpaper ? 'desktop-widgets' : 'widgets');
  frame.material = material;
  return { actor: frame.actor, frame, loaded: Promise.allSettled(loading).then(() => {}) };
}
