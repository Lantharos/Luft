import Gio from 'gi://Gio';

import type { Cell } from './model/placement.js';
import type { StorageKinds } from './sources/storage.js';

export type Arrangement = 'grid' | 'free';
export type Sort = 'name' | 'kind' | 'modified';
type IconSize = 'small' | 'medium' | 'large';

export interface Metrics { icon: number; cell: Cell; }

const METRICS: Record<IconSize, Metrics> = {
  small: { icon: 40, cell: { width: 88, height: 82 } },
  medium: { icon: 52, cell: { width: 100, height: 96 } },
  large: { icon: 68, cell: { width: 120, height: 114 } },
};
export const SCHEMA = 'com.lantharos.kestrel.desktop';
const KEYS = ['icons', 'home', 'trash', 'drives', 'network', 'arrangement', 'sort', 'size'] as const;
export type PreferenceKey = typeof KEYS[number];

export class DesktopPreferences {
  readonly settings = new Gio.Settings({ schema_id: SCHEMA });
  private readonly signals: number[];

  constructor(changed: (key: PreferenceKey) => void) {
    this.signals = KEYS.map(key => this.settings.connect(`changed::${key}`, () => changed(key)));
  }

  get on(): boolean { return this.settings.get_boolean('icons'); }
  get home(): boolean { return this.settings.get_boolean('home'); }
  get trash(): boolean { return this.settings.get_boolean('trash'); }
  get storage(): StorageKinds { return { drives: this.settings.get_boolean('drives'), network: this.settings.get_boolean('network') }; }
  get arrangement(): Arrangement { return this.settings.get_string('arrangement') as Arrangement; }
  set arrangement(value: Arrangement) { this.settings.set_string('arrangement', value); }
  get sort(): Sort { return this.settings.get_string('sort') as Sort; }
  set sort(value: Sort) { this.settings.set_string('sort', value); }
  get metrics(): Metrics { return METRICS[this.settings.get_string('size') as IconSize]; }

  destroy(): void {
    for (const id of this.signals) this.settings.disconnect(id);
  }
}
