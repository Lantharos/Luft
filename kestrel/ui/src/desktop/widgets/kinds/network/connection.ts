import Gio from 'gi://Gio';
import type GObject from 'gi://GObject';
import NM from 'gi://NM';

import type { Source } from '../../core/live.js';

Gio._promisify(NM.Client, 'new_async');

interface AsyncClient {
  new_async(cancellable: Gio.Cancellable | null): Promise<NM.Client>;
}

export interface Connection {
  name: string;
  icon: string;
  /** The network interface it goes through, such as `wlp2s0`. */
  iface: string;
  /** The Wi-Fi signal from 0 to 100, on Wi-Fi. */
  strength: number | null;
  /** The link's speed in megabits a second, when the device says. */
  speed: number | null;
  addresses: string[];
}

let client: NM.Client | null = null;
let loading: Promise<NM.Client> | null = null;

const nmClient = () => loading ??= (NM.Client as unknown as AsyncClient).new_async(null).then(made => client = made);

function signalIcon(strength: number): string {
  if (strength > 80) return 'network-wireless-signal-excellent-symbolic';
  if (strength > 55) return 'network-wireless-signal-good-symbolic';
  if (strength > 30) return 'network-wireless-signal-ok-symbolic';
  if (strength > 5) return 'network-wireless-signal-weak-symbolic';
  return 'network-wireless-signal-none-symbolic';
}

function iconOf(device: NM.Device, strength: number | null): string {
  if (strength !== null) return signalIcon(strength);
  if (device.device_type === NM.DeviceType.MODEM) return 'network-cellular-connected-symbolic';
  return 'network-wired-symbolic';
}

const addressesOf = (config: NM.IPConfig | null) => (config?.get_addresses() ?? []).map(address => address.get_address()).filter(address => !address.startsWith('fe80:'));

/** The connection to the internet, or `null` while there's none. */
export function primaryConnection(): Connection | null {
  const active = client?.get_primary_connection();
  const device = active?.get_devices()[0];
  if (!active || !device || active.state !== NM.ActiveConnectionState.ACTIVATED) return null;
  const point = device instanceof NM.DeviceWifi ? device.get_active_access_point() : null;
  const strength = point ? point.get_strength() : null;
  const speed = device instanceof NM.DeviceEthernet ? device.get_speed() : device instanceof NM.DeviceWifi ? device.get_bitrate() / 1000 : 0;
  return {
    name: active.get_id(),
    icon: iconOf(device, strength),
    iface: device.get_ip_iface() || device.get_iface(),
    strength,
    speed: speed || null,
    addresses: [...addressesOf(device.get_ip4_config()), ...addressesOf(device.get_ip6_config())],
  };
}

const DEVICE_CHANGES = ['notify::ip4-config', 'notify::ip6-config', 'notify::state'];

export const connectionNews: Source = changed => {
  const owner = {};
  let watched: GObject.Object[] = [];
  let stopped = false;
  const unwatch = () => {
    for (const object of watched) object.disconnectObject(owner);
    watched = [];
  };
  const watch = (object: GObject.Object, signals: string[]) => {
    object.connectObject(...signals.flatMap(signal => [signal, () => rewatch()]), owner);
    watched.push(object);
  };
  const rewatch = () => {
    unwatch();
    const active = client!.get_primary_connection();
    watch(client!, ['notify::primary-connection']);
    const device = active?.get_devices()[0];
    if (active) watch(active, ['notify::state']);
    if (device instanceof NM.DeviceWifi) {
      watch(device, [...DEVICE_CHANGES, 'notify::active-access-point', 'notify::bitrate']);
      const point = device.get_active_access_point();
      if (point) watch(point, ['notify::strength']);
    } else if (device) {
      watch(device, device instanceof NM.DeviceEthernet ? [...DEVICE_CHANGES, 'notify::speed'] : DEVICE_CHANGES);
    }
    changed();
  };
  void nmClient().then(() => {
    if (!stopped) rewatch();
  });
  return () => {
    stopped = true;
    unwatch();
  };
};
