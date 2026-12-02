import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const NAME = 'com.lantharos.Calendar1';
const PATH = '/com/lantharos/Calendar1';

export interface ServiceCalendar {
  id: string;
  title: string;
  color: string;
  shown: boolean;
  writable: boolean;
}

export interface ServiceEvent {
  id: string;
  calendarId: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location?: string;
  joinUrl?: string;
  alerts: number[];
}

async function ask<T>(method: string, parameters: GLib.Variant | null = null): Promise<T> {
  const reply = await Gio.DBus.session.call(NAME, PATH, NAME, method, parameters, new GLib.VariantType('(s)'), Gio.DBusCallFlags.NONE, -1, null);
  const [text] = reply.deepUnpack() as [string];
  return JSON.parse(text) as T;
}

export const calendars = () => ask<ServiceCalendar[]>('Calendars');

export const events = (start: number, end: number) => ask<ServiceEvent[]>('Events', new GLib.Variant('(xx)', [start, end]));

/** Starts the service, and runs `changed` once it runs, again whenever it says something changed, and when it starts again. */
export function watch(changed: () => void): () => void {
  const subscription = Gio.DBus.session.signal_subscribe(NAME, NAME, 'Changed', PATH, null, Gio.DBusSignalFlags.NONE, () => changed());
  const watcher = Gio.bus_watch_name(Gio.BusType.SESSION, NAME, Gio.BusNameWatcherFlags.AUTO_START, () => changed(), null);
  return () => {
    Gio.DBus.session.signal_unsubscribe(subscription);
    Gio.bus_unwatch_name(watcher);
  };
}
