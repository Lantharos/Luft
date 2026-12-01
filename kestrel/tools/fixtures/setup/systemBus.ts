import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {BASIC_NAMES, publishBasics} from '../system/basics.js';
import {FINGERPRINT_NAME, publishFingerprint} from '../system/security/fingerprint.js';
import {FIREWALL_NAME, publishFirewall} from '../system/network/firewall.js';
import {publishSecurity, SECURITY_NAMES, variants} from '../system/security/security.js';
import {publishSignIn, SIGN_IN_NAME} from '../system/security/signIn.js';
import {publishUdisks} from '../system/devices/udisks/service.js';
import {INSTALLER_NAME, publishInstaller} from './installer.js';
import {NETWORK_MANAGER_NAME, publishNetworkManager} from './networkManager.js';
import {ORGANIZATION_NAME, publishOrganization} from './organization.js';

const CALLS = `<node><interface name="com.lantharos.KestrelChecks.Calls">
  <method name="Take"><arg type="as" direction="out"/></method>
</interface></node>`;
const TRUST_CONTROL = `<node><interface name="com.lantharos.KestrelChecks.Trust">
  <method name="SetSigningKey"><arg type="s" direction="in"/></method>
</interface></node>`;

const calls: string[] = [];
const signingKey = {State: 'none', Available: true, Reason: '', Missed: 0, MissedThisBoot: false};
const published: Gio.DBusExportedObject[] = [];

function publish(xml: string, implementation: object, path: string) {
  const exported = Gio.DBusExportedObject.wrapJSObject(xml, implementation);
  exported.export(Gio.DBus.system, path);
  published.push(exported);
  return exported;
}

publishBasics(publish, calls);
publish(CALLS, {Take: () => calls.splice(0)}, '/com/lantharos/KestrelChecks');
publish(TRUST_CONTROL, {SetSigningKey: (state: string) => (signingKey.State = state)}, '/com/lantharos/KestrelChecks/Trust');
const udisks = publishUdisks(calls);
publishSecurity(publish, calls, udisks, {
  get SigningKey() {
    return variants({State: 's', Available: 'b', Reason: 's', Missed: 'u', MissedThisBoot: 'b'}, signingKey);
  },
  EnrollSigningKey: () => {
    calls.push('EnrollSigningKey');
    return '48203917';
  },
});
publishInstaller(publish, calls);
publishOrganization(publish, calls, udisks);
publishNetworkManager(calls);
publishFirewall(publish, calls, () => {}, [['/org/freedesktop/NetworkManager/Settings/1', 'Lindenstraße 12']]);
publishSignIn(publish, publishFingerprint(publish, calls));

for (const name of [...BASIC_NAMES, 'com.lantharos.KestrelChecks', 'org.freedesktop.UDisks2', INSTALLER_NAME, NETWORK_MANAGER_NAME, FIREWALL_NAME, FINGERPRINT_NAME, SIGN_IN_NAME, ORGANIZATION_NAME, ...SECURITY_NAMES])
  Gio.bus_own_name_on_connection(Gio.DBus.system, name, Gio.BusNameOwnerFlags.NONE, null, null);
new GLib.MainLoop(null, false).run();
