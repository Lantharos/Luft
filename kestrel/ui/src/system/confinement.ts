import GLib from 'gi://GLib';

import { organizationPolicy, type Kiosk } from './policy.js';

const SETTINGS = 'com.lantharos.settings';
const ONE_APP_SETTINGS = ['network', 'network/wifi', 'sound', 'sound/custom'];

export type Confinement = { kind: 'kiosk'; kiosk: Kiosk } | { kind: 'one-app'; apps: readonly string[] };

/** How the policy confines the account signed in here, or null when it doesn't. */
export function confinement(): Confinement | null {
  const policy = organizationPolicy();
  const account = GLib.get_user_name();
  const { kiosk } = policy;
  if (kiosk?.account === account) return { kind: 'kiosk', kiosk };
  if (policy.oneAppAccounts.includes(account)) return { kind: 'one-app', apps: [SETTINGS, ...policy.oneApps] };
  return null;
}

/** Whether this account may open the app, by its app ID or launcher name. */
export function allowsApp(id: string): boolean {
  const confined = confinement();
  if (!confined) return true;
  const app = id.replace(/\.desktop$/, '');
  return confined.kind === 'one-app' ? confined.apps.includes(app) : confined.kiosk.app === app;
}

export function allowsSettingsPage(id: string): boolean {
  return confinement()?.kind !== 'one-app' || ONE_APP_SETTINGS.includes(id);
}
