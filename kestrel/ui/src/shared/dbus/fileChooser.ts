import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const PORTAL = 'org.freedesktop.portal.Desktop';
const PORTAL_PATH = '/org/freedesktop/portal/desktop';
const CHOOSER = 'org.freedesktop.portal.FileChooser';
const REQUEST = 'org.freedesktop.portal.Request';

let requests = 0;

export function askFileChooser(method: 'OpenFile' | 'SaveFile', title: string, options: Record<string, GLib.Variant>): Promise<string[]> {
  const bus = Gio.DBus.session;
  const token = `kestrel_${++requests}`;
  const sender = bus.get_unique_name()!.slice(1).replaceAll('.', '_');
  const request = `${PORTAL_PATH}/request/${sender}/${token}`;
  return new Promise((resolve, reject) => {
    const subscription = bus.signal_subscribe(PORTAL, REQUEST, 'Response', request, null, Gio.DBusSignalFlags.NONE,
      (_connection, _sender, _path, _iface, _signal, parameters) => {
        bus.signal_unsubscribe(subscription);
        const [response, results] = parameters.recursiveUnpack() as [number, { uris?: string[] }];
        resolve(response === 0 ? results.uris ?? [] : []);
      });
    const chooserOptions = { handle_token: GLib.Variant.new_string(token), modal: GLib.Variant.new_boolean(true), ...options };
    bus.call(PORTAL, PORTAL_PATH, CHOOSER, method, new GLib.Variant('(ssa{sv})', ['', title, chooserOptions]),
      null, Gio.DBusCallFlags.NONE, -1, null, (_bus, result) => {
        try {
          bus.call_finish(result);
        } catch (error) {
          bus.signal_unsubscribe(subscription);
          reject(error);
        }
      });
  });
}
