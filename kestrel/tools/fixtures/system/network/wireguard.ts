import type Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type {NetworkManagerHost} from './wifi.js';

const CONNECTION = '/org/freedesktop/NetworkManager/Settings/4';
const UUID = '0f6e2d8a-51c4-4b7e-9a3d-7c2b1e5f8a64';
const PRIVATE_KEY = 'yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=';
const SERVER_KEY = 'xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=';
export const WIREGUARD_NAME = 'Office';

type Settings = Record<string, Record<string, GLib.Variant>>;

const variant = (signature: string, value: unknown) => new GLib.Variant(signature, value);

export class WireGuard {
  presharedKeys: string[] = [];
  private connection: Gio.DBusExportedObject | null = null;

  constructor(private readonly host: NetworkManagerHost) {}

  add() {
    [this.connection] = this.host.object(CONNECTION, [['.Settings.Connection', {
      Unsaved: false,
      GetSettings: () => this.settings(),
      GetSecrets: (setting: string) => (setting === 'wireguard' ? {wireguard: {'private-key': variant('s', PRIVATE_KEY)}} : {}),
      Update: (settings: Settings) => this.update(settings),
    }]]);
    this.host.addConnection(CONNECTION);
  }

  remove() {
    this.host.removeConnection(CONNECTION);
    this.host.remove(CONNECTION);
    this.connection = null;
    this.presharedKeys = [];
  }

  private settings(): Settings {
    const peer: Record<string, GLib.Variant> = {'public-key': variant('s', SERVER_KEY), 'endpoint': variant('s', 'vpn.example.com:51820'),
      'allowed-ips': variant('as', ['0.0.0.0/0', '::/0'])};
    if (this.presharedKeys.length > 0) peer['preshared-key-flags'] = variant('u', 0);
    return {
      'connection': {id: variant('s', WIREGUARD_NAME), uuid: variant('s', UUID), type: variant('s', 'wireguard'), 'interface-name': variant('s', 'Office')},
      'wireguard': {'private-key-flags': variant('u', 0), 'peers': variant('aa{sv}', [peer])},
      'ipv4': {'method': variant('s', 'manual'), 'address-data': variant('aa{sv}', [{address: variant('s', '10.0.0.2'), prefix: variant('u', 32)}])},
      'ipv6': {method: variant('s', 'disabled')},
    };
  }

  private update(settings: Settings) {
    const wireguard = settings.wireguard ?? {};
    const privateKey = wireguard['private-key']?.deepUnpack();
    const peers = (wireguard.peers?.recursiveUnpack() ?? []) as Record<string, unknown>[];
    this.presharedKeys = privateKey === PRIVATE_KEY ? peers.map(peer => String(peer['preshared-key'] ?? '')).filter(Boolean) : [];
    this.connection!.emit_signal('Updated', null);
  }
}
