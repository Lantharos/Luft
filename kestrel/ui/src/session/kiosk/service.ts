import Gio from 'gi://Gio';

const NAME = 'com.lantharos.Kiosk1';
const PATH = '/com/lantharos/Kiosk1';

type Method = 'Authorize' | 'Leave' | 'Unlock' | 'Lock' | 'Restart';

/** Asks the system's kiosk service, which may first ask polkit for an administrator. */
export async function askKiosk(method: Method): Promise<void> {
  await Gio.DBus.system.call(NAME, PATH, NAME, method, null, null, Gio.DBusCallFlags.ALLOW_INTERACTIVE_AUTHORIZATION, -1, null);
}

/** Calls `arrived` whenever a security key or smart card an administrator enrolled turns up. */
export function onAdministratorArrived(arrived: () => void): () => void {
  const subscription = Gio.DBus.system.signal_subscribe(NAME, NAME, 'AdministratorArrived', PATH, null, Gio.DBusSignalFlags.NONE, () => arrived());
  return () => Gio.DBus.system.signal_unsubscribe(subscription);
}
