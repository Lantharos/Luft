import type {LuftApp} from '../../lib/apps/luftApp.js';
import {useScheme, type Scheme} from '../lib/palette.js';
import {show} from './navigation.js';

const PAGES = ['bluetooth', 'network', 'network/ethernet', 'network/vpn', 'network/firewall', 'network/proxy', 'display', 'sound', 'power', 'input', 'input/shortcuts',
  'input/dictation', 'appearance/fonts', 'appearance/cursors', 'windows', 'accessibility', 'apps', 'security',
  'security/encryption', 'security/keyring', 'security/remote-login', 'accounts', 'accounts/login', 'language', 'system', 'system/update-settings'];

const DOCUMENTED_PAGES = ['security', 'sound', 'windows'];

async function visit(app: LuftApp, scheme: Scheme, pages: string[]) {
  useScheme(scheme);
  await app.settle(() => true);
  for (const page of pages) (await show(app, page)).save(`settings-${page.replaceAll('/', '-')}-${scheme}`);
}

export async function checkPages(app: LuftApp) {
  await visit(app, 'light', DOCUMENTED_PAGES);
  await visit(app, 'dark', PAGES);
}
