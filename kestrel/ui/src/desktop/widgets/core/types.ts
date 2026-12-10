import type Clutter from 'gi://Clutter';

import type { MenuEntry } from '../../menus/contextMenus.js';

import type { Pace } from './pace.js';

export type WidgetSize = 'small' | 'wide' | 'tall' | 'large' | 'extra-wide' | 'extra-large';
export type Material = 'glass' | 'plain';
export type WidgetOptions = Readonly<Record<string, unknown>>;

/** How a widget draws its own ground: on a tile that follows the material, edge to edge like a photo, or on paper like a note. */
export type Ground = 'tile' | 'picture' | 'paper';

export type OptionField =
  | { type: 'choice'; key: string; label: string; choices: readonly { value: string; label: string }[] }
  | { type: 'switch'; key: string; label: string }
  | { type: 'text'; key: string; label: string; placeholder?: string }
  | { type: 'moment'; key: string; label: string }
  | { type: 'cities'; key: string; label: string; most: number }
  | { type: 'calendars'; key: string; label: string }
  | { type: 'photos'; key: string; label: string };

export interface WidgetContext {
  readonly size: WidgetSize;
  readonly width: number;
  readonly height: number;
  readonly options: WidgetOptions;
  readonly pace: Pace;
  /** Whether it shows in the picker, where it stays still and takes no input. */
  readonly preview: boolean;
  /** Keeps what the widget changed itself, such as a note's text. */
  save(options: WidgetOptions): void;
  /** Puts another widget next to this one, where the place allows it. */
  add(kind: string, options: WidgetOptions): void;
  /** Content the widget loads itself, such as a photo, which the desktop waits for before it first shows. */
  firstContent(loading: Promise<unknown>): void;
}

export interface WidgetKind {
  readonly id: string;
  readonly name: () => string;
  readonly category: () => string;
  readonly sizes: readonly WidgetSize[];
  /** Whether it shows nothing private and needs no input, so a lock screen may show it. */
  readonly lockScreen: boolean;
  readonly ground: Ground;
  readonly defaults: WidgetOptions;
  readonly options?: () => readonly OptionField[];
  /** More entries for its menu on the desktop, after the usual ones. */
  readonly menu?: () => readonly MenuEntry[];
  create(context: WidgetContext): Clutter.Actor;
}
