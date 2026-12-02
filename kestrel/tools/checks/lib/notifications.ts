import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {Main} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {call} from './dbus.js';

export function clearNotifications() {
  for (const source of Main.messageTray.getSources())
    for (const notification of [...source.notifications]) notification.destroy();
}

export async function notify(app: string, title: string, body: string, actions: string[] = []) {
  const reply = await call('org.gnome.Shell', '/org/freedesktop/Notifications', 'org.freedesktop.Notifications', 'Notify',
    new GLib.Variant('(susssasa{sv}i)', [app, 0, '', title, body, actions, {
      'x-shell-sender': new GLib.Variant('s', Gio.DBus.session.get_unique_name()!),
      'x-shell-sender-pid': new GLib.Variant('u', app.length),
    }, -1]), '(u)');
  return reply.deepUnpack<[number]>()[0];
}
