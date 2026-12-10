import type { Disposable } from '../types.js';
import type { ActionItem, View } from './surfaces.js';

/** How much of the desktop's grid a widget takes: one cell, two across, two down, two by two, four across, or four across and two down. */
export type WidgetSize = 'small' | 'wide' | 'tall' | 'large' | 'extra-wide' | 'extra-large';

export interface Widgets {
  /**
   * Offers a widget in the widget picker. People put it on their desktop, as often as they like and in the sizes it
   * has, and Kestrel draws each one from views the extension gives, on glass or straight on the wallpaper.
   */
  add(widget: DesktopWidgetOptions): DesktopWidget;
}

export interface WidgetLayout {
  readonly size: WidgetSize;
  /** The widget's width and height in pixels, for pictures and rings to fill. */
  readonly width: number;
  readonly height: number;
}

export interface DesktopWidgetOptions {
  /** Names the widget among the extension's widgets, lowercase with dashes. Placed widgets are kept by this key, so keep it the same across versions. */
  key: string;
  /** Its name in the widget picker and for screen readers. */
  name: string;
  /** The sizes people can choose from, in the order the picker shows them. */
  sizes: readonly WidgetSize[];
  /** What it shows in a size. Kestrel calls it for every size shown and again after {@link DesktopWidget.refresh}. */
  content(layout: WidgetLayout): View;
  /**
   * Runs when its widgets start showing and when the last one stops: none are on the desktop or in the picker, or the
   * desktop is covered, behind something full screen, or the display is off. Only follow what they show while it's on.
   */
  onShownChanged?(shown: boolean): void;
  /** Entries to add to its menu on the desktop, after Kestrel's own. */
  menu?: ActionItem[];
}

export interface DesktopWidget extends Disposable {
  update(changes: Partial<Omit<DesktopWidgetOptions, 'key' | 'sizes'>>): void;
  /** Asks for `content` again, when what it shows has changed. */
  refresh(): void;
}
