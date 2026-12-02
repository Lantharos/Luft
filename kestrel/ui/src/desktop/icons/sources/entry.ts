import type Gio from 'gi://Gio';

import type { DesktopItem } from '../model/placement.js';
import type { Tone } from './kinds.js';

export type Section = 'home' | 'drives' | 'files' | 'trash';
export type DesktopObject = 'folder' | 'home' | 'trash' | 'trash-full' | 'disk' | 'usb' | 'disc' | 'network';

export interface Storage {
  readonly mount: Gio.Mount | null;
  readonly volume: Gio.Volume | null;
}

export interface Entry extends DesktopItem {
  readonly section: Section;
  readonly name: string;
  readonly file: Gio.File | null;
  readonly icon: Gio.Icon;
  readonly tone: Tone;
  readonly object: DesktopObject | null;
  readonly mark: Gio.Icon | null;
  readonly tint: string | null;
  readonly contentType: string;
  readonly modified: number;
  readonly folder: boolean;
  readonly picture: Gio.File | null;
  readonly editable: boolean;
  /** The suffix that marks a locked file or vault, kept on disk but not shown. */
  readonly lockedSuffix: string | null;
  readonly storage: Storage | null;
  readonly signature: string;
}

export const FILE_PREFIX = 'file:';
export const fileId = (name: string): string => `${FILE_PREFIX}${name}`;
