import {WIREGUARD_NAME} from '../../../../fixtures/system/network/wireguard.js';
import type {LuftApp} from '../../../lib/apps/luftApp.js';
import type {Query} from '../../../lib/apps/probe.js';
import {checks} from '../../../lib/check.js';
import {type} from '../../../lib/input/input.js';
import {control} from '../../../network/lib/networkManager.js';
import {changes} from '../../lib/apps.js';
import {show} from '../navigation.js';

const PRESHARED_KEY = 'FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=';
const AT = {
  settings: {role: 'button', name: 'Connection settings'},
  warning: {text: 'No preshared key'},
  add: {role: 'button', name: 'Add key'},
  field: {role: 'textbox', name: 'Preshared key'},
  save: {role: 'button', name: 'Save'},
} satisfies Record<string, Query>;

const {eventually} = checks('Luft app');

const click = (app: LuftApp, control: Query, label: string) => changes(app, label, async () => app.click(await app.find(control)));

async function presharedKeys() {
  const reply = await control('PresharedKeys', null, '(as)');
  return reply.deepUnpack()[0];
}

export async function checkWireGuard(app: LuftApp) {
  await control('AddWireGuard');
  try {
    await show(app, 'network/vpn');
    (await click(app, AT.settings, `${WIREGUARD_NAME} opens its settings`)).save('settings-wireguard-no-preshared-key-dark');
    await app.find(AT.warning);
    (await click(app, AT.add, 'adding a preshared key opens a dialog')).save('settings-wireguard-preshared-key-dark');
    app.click(await app.find(AT.field));
    type(PRESHARED_KEY);
    await click(app, AT.save, 'saving the key closes the dialog');
    await eventually(async () => (await presharedKeys()).includes(PRESHARED_KEY), 'the key reaches NetworkManager with the private key kept');
    await app.waitUntil(async () => !(await app.all(AT.warning)).length, 'the warning goes away once the VPN has a preshared key');
    (await app.settle(() => true)).save('settings-wireguard-preshared-key-added-dark');
  } finally {
    await control('RemoveWireGuard');
  }
}
