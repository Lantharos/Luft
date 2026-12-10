import Gio from 'gi://Gio';

import { PARTS, PLACE_KEYS, type Place, type Places } from './places.js';

export const CLOCK_FACES = ['monument', 'centered', 'stacked', 'serif', 'heavy', 'thin'] as const;
export const MATERIALS = ['frosted', 'fluted', 'luca', 'maris', 'niko', 'rina', 'clear'] as const;
export const DATE_POSITIONS = ['above', 'below'] as const;
export const TRANSITIONS = ['fade', 'slide'] as const;

export type ClockFace = (typeof CLOCK_FACES)[number];
export type Material = (typeof MATERIALS)[number];
export type DatePosition = (typeof DATE_POSITIONS)[number];
export type Transition = (typeof TRANSITIONS)[number];

export interface LockLook {
  clock: ClockFace;
  clockColor: string;
  clockSize: number;
  date: DatePosition;
  material: Material;
  picture: string;
  places: Places;
  shown: string;
  transition: Transition;
  widgets: readonly string[];
}

type Named = Exclude<keyof LockLook, 'widgets' | 'places' | 'clockSize'>;

const KEYS: Record<Named, string> = {
  clock: 'lock-screen-clock',
  clockColor: 'lock-screen-clock-color',
  date: 'lock-screen-date',
  material: 'lock-screen-material',
  picture: 'lock-screen-picture',
  shown: 'lock-screen-picture-shown',
  transition: 'lock-screen-transition',
};

const WIDGETS_KEY = 'lock-screen-widgets';
const SIZE_KEY = 'lock-screen-clock-size';
const LOOK_KEYS = [...Object.values(KEYS), ...Object.values(PLACE_KEYS), WIDGETS_KEY, SIZE_KEY];

export const slides = ({ material, transition }: LockLook): boolean => transition === 'slide' && material !== 'clear';

function readLook(settings: Gio.Settings): LockLook {
  const read = (key: Named) => settings.get_string(KEYS[key]);
  return {
    clock: read('clock') as ClockFace,
    clockColor: read('clockColor'),
    clockSize: settings.get_double(SIZE_KEY),
    date: read('date') as DatePosition,
    material: read('material') as Material,
    picture: read('picture'),
    places: Object.fromEntries(PARTS.map(part => [part, settings.get_string(PLACE_KEYS[part]) as Place])) as Places,
    shown: read('shown'),
    transition: read('transition') as Transition,
    widgets: settings.get_strv(WIDGETS_KEY),
  };
}

function writeLook(settings: Gio.Settings, look: LockLook): void {
  settings.delay();
  for (const [field, key] of Object.entries(KEYS) as [Named, string][])
    if (settings.get_string(key) !== look[field]) settings.set_string(key, look[field]);
  for (const part of PARTS)
    if (settings.get_string(PLACE_KEYS[part]) !== look.places[part]) settings.set_string(PLACE_KEYS[part], look.places[part]);
  if (settings.get_double(SIZE_KEY) !== look.clockSize) settings.set_double(SIZE_KEY, look.clockSize);
  if (settings.get_strv(WIDGETS_KEY).join('\n') !== look.widgets.join('\n')) settings.set_strv(WIDGETS_KEY, [...look.widgets]);
  settings.apply();
}

export class LookSource {
  private readonly listeners = new Set<(look: LockLook) => void>();

  constructor(private current: LockLook) {}

  get look(): LockLook {
    return this.current;
  }

  set look(look: LockLook) {
    this.current = look;
    for (const listener of [...this.listeners]) listener(look);
  }

  watch(changed: (look: LockLook) => void): () => void {
    this.listeners.add(changed);
    return () => this.listeners.delete(changed);
  }
}

let shared: { settings: Gio.Settings; source: LookSource } | null = null;

function sharedLook(): { settings: Gio.Settings; source: LookSource } {
  if (shared) return shared;
  const settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });
  const source = new LookSource(readLook(settings));
  for (const key of LOOK_KEYS) settings.connect(`changed::${key}`, () => (source.look = readLook(settings)));
  shared = { settings, source };
  return shared;
}

export const settingsLook = (): LookSource => sharedLook().source;

export const saveLook = (look: LockLook): void => writeLook(sharedLook().settings, look);
