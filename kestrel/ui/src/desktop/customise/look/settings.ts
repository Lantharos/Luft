import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const INTERFACE = 'org.gnome.desktop.interface';
export const BACKGROUND = 'org.gnome.desktop.background';
export const KESTREL = 'com.lantharos.kestrel';
export const GLASS = 'com.lantharos.kestrel.glass';
export const DESKTOP = 'com.lantharos.kestrel.desktop';
const WIDGETS = 'com.lantharos.kestrel.widgets';
export const NOTIFICATIONS = 'org.gnome.desktop.notifications';

export type Values = Record<string, Record<string, unknown>>;

/** The settings a theme holds, the same ones Settings saves into a theme. */
export const LOOK: Record<string, string[]> = {
  [INTERFACE]: ['color-scheme', 'font-name', 'document-font-name', 'monospace-font-name', 'cursor-theme'],
  [BACKGROUND]: ['picture-uri', 'picture-uri-dark', 'picture-options'],
  [KESTREL]: ['live-wallpaper', 'live-wallpaper-dark', 'wallpaper-focus', 'wallpaper-focus-dark', 'wallpaper-shuffle', 'wallpaper-shuffle-every',
    'dark-schedule', 'dark-schedule-from', 'dark-schedule-to', 'accent', 'accent-color', 'pure-black', 'rounded-window-corners',
    'taskbar-arrangement', 'taskbar-style', 'taskbar-look', 'taskbar-size', 'gust-look', 'app-icon-style', 'app-icon-tint', 'theme-apps',
    'lock-screen-material', 'lock-screen-clock', 'lock-screen-clock-place', 'lock-screen-clock-color', 'lock-screen-clock-size', 'lock-screen-date',
    'lock-screen-widgets-place', 'lock-screen-sign-in-place', 'lock-screen-transition'],
  [GLASS]: ['taskbar', 'surfaces', 'windows', 'see-through', 'widgets', 'blurs', 'rina-frost'],
  [DESKTOP]: ['icons', 'arrangement', 'sort', 'size'],
};

const EDITED: Record<string, string[]> = {
  ...LOOK,
  [INTERFACE]: [...LOOK[INTERFACE], 'text-scaling-factor', 'cursor-size'],
  [KESTREL]: [...LOOK[KESTREL], 'wallpaper-focus-chosen', 'gust-pin-new-apps', 'taskbar-gust-button', 'taskbar-shown', 'taskbar-auto-hide', 'taskbar-show-pinned',
    'taskbar-windows-per-workspace', 'taskbar-badges', 'taskbar-displays', 'taskbar-windows-per-display', 'live-wallpaper-on-battery', 'lock-screen-content'],
  [DESKTOP]: [...LOOK[DESKTOP], 'home', 'trash', 'drives', 'network', 'places'],
  [GLASS]: [...LOOK[GLASS], 'wallpaper-on-power-saver'],
  [WIDGETS]: ['placed'],
  [NOTIFICATIONS]: ['show-in-lock-screen'],
};
const STILLS: [string, string][] = [['live-wallpaper', 'picture-uri'], ['live-wallpaper-dark', 'picture-uri-dark']];

const opened = new Map<string, Gio.Settings>();

export function settingsOf(schema: string): Gio.Settings {
  let settings = opened.get(schema);
  if (!settings) {
    settings = new Gio.Settings({ schema_id: schema });
    opened.set(schema, settings);
  }
  return settings;
}

function* known(groups: Record<string, string[]>): Generator<[Gio.Settings, string]> {
  for (const [schema, keys] of Object.entries(groups)) {
    const settings = settingsOf(schema);
    for (const key of keys) if (settings.settings_schema.has_key(key)) yield [settings, key];
  }
}

/** Everything editing can change, to put back when it's cancelled. */
export class Snapshot {
  private readonly values = [...known(EDITED)].map(([settings, key]) => [settings, key, settings.get_value(key)] as const);

  restore(): void {
    for (const [settings, key, value] of this.values) if (!settings.get_value(key).equal(value)) settings.set_value(key, value);
  }
}

export function capture(): Values {
  const values: Values = {};
  for (const [settings, key] of known(LOOK)) (values[settings.schema_id] ??= {})[key] = settings.get_value(key).recursiveUnpack();
  for (const key of stillsOf(values)) delete values[BACKGROUND]?.[key.split('/')[1]];
  return values;
}

function variantOf(settings: Gio.Settings, key: string, value: unknown): GLib.Variant {
  return new GLib.Variant(settings.settings_schema.get_key(key).get_value_type().dup_string(), value);
}

function stillsOf(values: Values): Set<string> {
  return new Set(STILLS.filter(([live]) => values[KESTREL]?.[live]).map(([, still]) => `${BACKGROUND}/${still}`));
}

function* chosen(values: Values): Generator<[Gio.Settings, string, GLib.Variant]> {
  const left = stillsOf(values);
  for (const [settings, key] of known(LOOK)) {
    if (left.has(`${settings.schema_id}/${key}`)) continue;
    const value = values[settings.schema_id]?.[key];
    yield [settings, key, value === undefined ? settings.get_default_value(key)! : variantOf(settings, key, value)];
  }
}

/** Changes several keys of a schema at once, so whatever follows them sees one change. */
export function batch(schema: string, change: (settings: Gio.Settings) => void): void {
  const settings = new Gio.Settings({ schema_id: schema });
  settings.delay();
  change(settings);
  settings.apply();
}

export function apply(values: Values): void {
  const changes = new Map<string, [string, GLib.Variant][]>();
  for (const [settings, key, value] of chosen(values)) {
    if (!settings.get_value(key).equal(value)) changes.set(settings.schema_id, [...changes.get(settings.schema_id) ?? [], [key, value]]);
  }
  for (const [schema, keys] of changes) batch(schema, settings => keys.forEach(([key, value]) => settings.set_value(key, value)));
}

export function matches(values: Values): boolean {
  return [...chosen(values)].every(([settings, key, value]) => settings.get_value(key).equal(value));
}

export function watchLook(changed: () => void): () => void {
  const ids = Object.keys(EDITED).map(schema => [settingsOf(schema), settingsOf(schema).connect('changed', changed)] as const);
  return () => {
    for (const [settings, id] of ids) settings.disconnect(id);
  };
}
