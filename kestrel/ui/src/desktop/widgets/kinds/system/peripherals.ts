import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { Source } from '../../core/live.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const UPOWER = 'org.freedesktop.UPower';
const DEVICE = 'org.freedesktop.UPower.Device';
const ICONS: Record<number, string> = {
  5: 'input-mouse-symbolic', 6: 'input-keyboard-symbolic', 8: 'phone-symbolic', 12: 'input-tablet-symbolic', 17: 'audio-headset-symbolic',
  18: 'audio-speakers-symbolic', 19: 'audio-headphones-symbolic', 22: 'input-gaming-symbolic', 23: 'input-tablet-symbolic', 24: 'input-touchpad-symbolic',
};

export interface Peripheral { path: string; name: string; icon: string; percentage: number; }

async function call<T>(path: string, iface: string, method: string, parameters: GLib.Variant | null = null): Promise<T> {
  const reply = await Gio.DBus.system.call(UPOWER, path, iface, method, parameters, null, Gio.DBusCallFlags.NONE, -1, null);
  return reply.recursiveUnpack() as T;
}

async function read(path: string): Promise<Peripheral | null> {
  const [properties] = await call<[Record<string, unknown>]>(path, 'org.freedesktop.DBus.Properties', 'GetAll', new GLib.Variant('(s)', [DEVICE]));
  const type = properties.Type as number;
  if (properties.PowerSupply || !properties.IsPresent || !(type in ICONS)) return null;
  return { path, name: properties.Model as string, icon: ICONS[type], percentage: Math.round(properties.Percentage as number) };
}

let known: Peripheral[] = [];

export const peripherals = () => known;

export const peripheralNews: Source = changed => {
  let generation = 0;
  const refresh = async () => {
    const mine = ++generation;
    try {
      const [paths] = await call<[string[]]>('/org/freedesktop/UPower', UPOWER, 'EnumerateDevices');
      const found = (await Promise.all(paths.map(read))).filter((device): device is Peripheral => !!device);
      if (mine !== generation) return;
      known = found;
      changed();
    } catch (error) {
      if (!(error instanceof GLib.Error)) throw error;
    }
  };
  const subscriptions = [
    Gio.DBus.system.signal_subscribe(UPOWER, UPOWER, null, '/org/freedesktop/UPower', null, Gio.DBusSignalFlags.NONE, () => void refresh()),
    Gio.DBus.system.signal_subscribe(UPOWER, 'org.freedesktop.DBus.Properties', 'PropertiesChanged', null, DEVICE,
      Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE, () => void refresh()),
  ];
  void refresh();
  return () => {
    generation++;
    for (const subscription of subscriptions) Gio.DBus.system.signal_unsubscribe(subscription);
  };
};
