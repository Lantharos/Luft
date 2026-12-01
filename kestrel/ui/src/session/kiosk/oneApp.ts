import { t } from '../../shared/i18n/index.js';
import * as SystemActions from '../actions/systemActions.js';
import { Escape } from './escape.js';
import { askKiosk } from './service.js';
import { openApp } from './shown.js';

const SETTINGS = 'com.lantharos.settings';

/** Opens all of Settings for an administrator, and confines the account again once it closes. */
async function openSettings(): Promise<void> {
  try {
    await askKiosk('Unlock');
    openApp(SETTINGS, () => askKiosk('Lock').catch(error => logError(error, 'Couldn\'t confine the account again')));
  } catch (error) {
    logError(error as Error, 'Couldn\'t open Settings for an administrator');
  }
}

/** The administrator's way out of a one-app session. */
export function oneAppEscape(): Escape {
  return new Escape(() => [
    { label: t('confinement-escape-settings'), run: () => void openSettings() },
    { label: t('confinement-escape-sign-out'), run: () => SystemActions.getDefault().activateLogout() },
  ]);
}
