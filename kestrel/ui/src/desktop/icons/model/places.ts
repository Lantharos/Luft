import type { Spot } from './placement.js';

export interface Display { connector: string; width: number; height: number; }
type Positions = Record<string, [number, number]>;
type Stored = Record<string, Positions>;

export interface PlacesStore {
  get_string(key: 'places'): string;
  set_string(key: 'places', value: string): boolean;
}

const keyOf = ({ connector, width, height }: Display) => `${connector}@${width}x${height}`;

function sizeOf(key: string): [number, number] {
  const [width, height] = key.slice(key.lastIndexOf('@') + 1).split('x').map(Number);
  return [width, height];
}

export class Places {
  constructor(private readonly store: PlacesStore) {}

  private read(): Stored {
    return JSON.parse(this.store.get_string('places')) as Stored;
  }

  private positionsFor(stored: Stored, display: Display): Positions {
    const exact = stored[keyOf(display)];
    if (exact) return exact;
    const similar = Object.keys(stored).find(key => key.startsWith(`${display.connector}@`));
    if (!similar) return {};
    const [width, height] = sizeOf(similar);
    return Object.fromEntries(Object.entries(stored[similar]).map(([id, [x, y]]) => [id, [x * display.width / width, y * display.height / height]]));
  }

  saved(displays: readonly Display[]): Map<string, Spot> {
    const stored = this.read();
    const spots = new Map<string, Spot>();
    displays.forEach((display, area) => {
      for (const [id, [x, y]] of Object.entries(this.positionsFor(stored, display)))
        if (!spots.has(id)) spots.set(id, { area, x, y });
    });
    return spots;
  }

  remember(displays: readonly Display[], moved: ReadonlyMap<string, Spot>, present: ReadonlySet<string>): void {
    const stored = this.read();
    const keys = displays.map(keyOf);
    for (const key of keys) {
      const kept = Object.entries(stored[key] ?? {}).filter(([id]) => present.has(id) && !moved.has(id));
      stored[key] = Object.fromEntries(kept);
    }
    for (const [id, { area, x, y }] of moved) stored[keys[area]][id] = [x, y];
    for (const key of keys) if (!Object.keys(stored[key]).length) delete stored[key];
    this.store.set_string('places', JSON.stringify(stored));
  }

  forget(): void {
    this.store.set_string('places', '{}');
  }

  rename(from: string, to: string): void {
    const stored = this.read();
    let changed = false;
    for (const positions of Object.values(stored)) {
      if (!(from in positions)) continue;
      positions[to] = positions[from];
      delete positions[from];
      changed = true;
    }
    if (changed) this.store.set_string('places', JSON.stringify(stored));
  }
}
