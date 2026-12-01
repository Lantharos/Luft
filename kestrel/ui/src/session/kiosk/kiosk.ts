import { PortalBackend } from '../../portal/backend.js';
import { t } from '../../shared/i18n/index.js';
import type { Kiosk } from '../../system/policy.js';
import { Escape } from './escape.js';
import { askKiosk } from './service.js';
import { openApp, Shown } from './shown.js';

const SETTINGS = 'com.lantharos.settings';

function ask(method: Parameters<typeof askKiosk>[0]): void {
  askKiosk(method).catch(error => logError(error, `The kiosk service didn't ${method}`));
}

/** Starts the kiosk over once nobody has touched it for `seconds`, after someone did. */
function startOverWhenIdle(seconds: number): () => void {
  const monitor = global.backend.get_core_idle_monitor();
  let watch = monitor.add_user_active_watch(() => {
    watch = monitor.add_idle_watch(seconds * 1000, () => ask('Restart'));
  });
  return () => {
    if (watch) monitor.remove_watch(watch);
    watch = 0;
  };
}

/**
 * A kiosk session: only what the kiosk shows, full screen, with no taskbar, Start, notifications
 * or shortcuts, until an administrator lets someone out.
 */
export class KioskSession {
  private readonly portal = PortalBackend.minimal();
  private readonly shown: Shown;
  private readonly escape: Escape;
  private readonly stopIdle: () => void;

  constructor(kiosk: Kiosk) {
    this.shown = new Shown(kiosk);
    this.stopIdle = kiosk.resetAfter ? startOverWhenIdle(kiosk.resetAfter) : () => {};
    this.escape = new Escape(() => [
      { label: t('confinement-escape-restart'), run: () => ask('Restart') },
      { label: t('confinement-escape-settings'), run: () => void this.openSettings() },
      { label: t('confinement-escape-leave'), run: () => ask('Leave') },
    ]);
  }

  /** Opens Settings for the administrator, and starts the kiosk over clean once it closes. */
  private async openSettings(): Promise<void> {
    try {
      await askKiosk('Unlock');
      this.shown.fullscreen = false;
      this.stopIdle();
      openApp(SETTINGS, () => ask('Restart'));
    } catch (error) {
      logError(error as Error, 'Couldn\'t open Settings in the kiosk');
    }
  }

  destroy(): void {
    this.escape.destroy();
    this.shown.destroy();
    this.stopIdle();
    this.portal.destroy();
  }
}
