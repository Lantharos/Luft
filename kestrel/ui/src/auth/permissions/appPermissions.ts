import Gio from 'gi://Gio';

import { appsAnswering, answerOf, BACKGROUND_CLIPBOARD, FULL_ACCESS, lookup, setAnswer, watchStore, WINDOW_CAPTURE, type Apps, type Permission } from '../../shared/dbus/permissionStore.js';

const PASSWORD_MANAGERS = ['com.onepassword.OnePassword', 'org.keepassxc.KeePassXC', 'com.bitwarden.desktop'];
const ANSWERED_BY_DEFAULT = new Map<Permission, string[]>([[BACKGROUND_CLIPBOARD, PASSWORD_MANAGERS]]);
const PERMISSIONS = [FULL_ACCESS, BACKGROUND_CLIPBOARD, WINDOW_CAPTURE];

function answerDefaults(permission: Permission, apps: Apps): void {
  for (const app of ANSWERED_BY_DEFAULT.get(permission) ?? [])
    if (answerOf(apps, app) === null) void setAnswer(permission, app, 'yes').catch(error => console.error(`Kestrel couldn't give ${app} ${permission.table}`, error));
}

function apply(permission: Permission, apps: Apps): void {
  answerDefaults(permission, apps);
  global.context.set_permitted_apps(permission.table, appsAnswering(apps, 'yes'));
}

async function load(permission: Permission): Promise<void> {
  try {
    apply(permission, await lookup(Gio.DBus.session, permission));
  } catch (error) {
    console.error(`Kestrel couldn't read which apps have ${permission.table}`, error);
    apply(permission, {});
  }
}

export function followAppPermissions(): void {
  watchStore(PERMISSIONS, apply);
  void Promise.all(PERMISSIONS.map(load));
}
