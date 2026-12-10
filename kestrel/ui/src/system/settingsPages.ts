import Gio from 'gi://Gio';
import GLib from 'gi://GLib';


import { type Page, pageKeywords, type PageId } from '../../../../packages/web/settings-pages/pages.js';
import { inEnglish, locale, t } from '../shared/i18n/index.js';
import { openUri } from '../shared/apps/launch.js';

export { PAGES as SETTINGS_PAGES, type Page as SettingsPage, type PageId as SettingsPageId, pageTitle as settingsPageTitle } from '../../../../packages/web/settings-pages/pages.js';

export type SettingsLink = PageId | `${PageId}/${string}`;

export const settingsPageKeywords = (page: Page, copilotKey: boolean): string[] =>
  pageKeywords(page, copilotKey, t, locale() === 'en' ? undefined : inEnglish);

const CUSTOMISED: Partial<Record<string, string>> = { 'appearance': '', 'appearance/colors': 'colour', 'appearance/taskbar': 'taskbar', 'appearance/wallpaper': 'wallpaper',
  'appearance/themes': 'themes', 'appearance/lock': 'lock' };

/** Opens Settings at a page, or Customise for the look of the desktop, which is changed in place. */
export function openSettings(page: SettingsLink | null = null): void {
  const part = page === null ? undefined : CUSTOMISED[page];
  if (part === undefined) openUri(`kestrel-settings:${page ?? ''}`);
  else Gio.DBus.session.call('com.lantharos.Kestrel', '/com/lantharos/Kestrel/Appearance', 'com.lantharos.Kestrel.Appearance', 'Customise',
    new GLib.Variant('(s)', [part]), null, Gio.DBusCallFlags.NONE, -1, null, null);
}
