import Gio from 'gi://Gio';

const NAME = 'com.lantharos.Kiosk1';
const PATH = '/com/lantharos/Kiosk1';

type Method = 'Authorize' | 'Leave' | 'Unlock' | 'Lock' | 'Restart';

/** Asks the system's kiosk service, which may first ask polkit for an administrator. */
export async function askKiosk(method: Method): Promise<void> {
  await Gio.DBus.system.call(NAME, PATH, NAME, method, null, null, Gio.DBusCallFlags.ALLOW_INTERACTIVE_AUTHORIZATION, -1, null);
}
