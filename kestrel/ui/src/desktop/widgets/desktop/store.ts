import Gio from 'gi://Gio';

import type { Material, WidgetOptions, WidgetSize } from '../core/types.js';

export interface Placed {
  readonly id: string;
  readonly kind: string;
  readonly size: WidgetSize;
  /** The connector of the display it's on, such as `eDP-1`. */
  readonly display: string;
  readonly column: number;
  readonly row: number;
  readonly options: WidgetOptions;
}

/** The widgets on the desktop and how they look, kept in GSettings. */
export class WidgetStore {
  private readonly settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel.widgets' });
  private readonly signals: number[];
  private cached: Placed[] | null = null;

  constructor(changed: () => void) {
    this.signals = [
      this.settings.connect('changed::placed', () => {
        this.cached = null;
        changed();
      }),
      this.settings.connect('changed::look', changed),
    ];
  }

  get placed(): readonly Placed[] {
    this.cached ??= JSON.parse(this.settings.get_string('placed')) as Placed[];
    return this.cached;
  }

  get look(): Material {
    return this.settings.get_string('look') as Material;
  }

  set look(material: Material) {
    this.settings.set_string('look', material);
  }

  write(placed: readonly Placed[]): void {
    this.cached = [...placed];
    this.settings.set_string('placed', JSON.stringify(placed));
  }

  update(id: string, change: Partial<Omit<Placed, 'id'>>): void {
    this.write(this.placed.map(widget => widget.id === id ? { ...widget, ...change } : widget));
  }

  remove(id: string): void {
    this.write(this.placed.filter(widget => widget.id !== id));
  }

  add(widget: Placed): void {
    this.write([...this.placed, widget]);
  }

  destroy(): void {
    for (const id of this.signals) this.settings.disconnect(id);
  }
}
