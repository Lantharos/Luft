import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import { alertingApps } from './alertingApps.js';
import type { Answer } from './alertView.js';
import { SheetAlert } from './sheet.js';
import { StandaloneAlert } from './standalone.js';

type Shown = SheetAlert | StandaloneAlert;
type Owner = Meta.Window | string;

function appOf(alert: Meta.Alert): Shell.App | null {
  const appId = alert.get_app_id();
  if (appId) return Shell.AppSystem.get_default().lookup_app(`${appId}.desktop`);
  return Shell.WindowTracker.get_default().get_app_from_pid(alert.get_pid());
}

/**
 * Shows the alerts apps ask for over kestrel-alert-v1. Each window has one sheet up at a time, and
 * each app one alert of its own; the rest wait their turn.
 */
export class WindowAlerts {
  private readonly waiting = new Map<Owner, Meta.Alert[]>();
  private readonly shown = new Map<Owner, { alert: Meta.Alert; ui: Shown }>();

  constructor() {
    global.display.connectObject('alert-requested', (_display: Meta.Display, alert: Meta.Alert) => this.request(alert), this);
  }

  destroy(): void {
    global.display.disconnectObject(this);
    for (const [owner, { alert }] of this.shown) {
      alert.cancel();
      this.finish(owner);
    }
  }

  private request(alert: Meta.Alert): void {
    const parent = alert.get_parent();
    const owner: Owner = parent ?? `app:${alert.get_app_id() ?? alert.get_pid()}`;
    alert.connectObject('dismissed', () => this.dismissed(owner, alert), this);
    if (parent && !this.waiting.has(parent) && !this.shown.has(parent))
      parent.connectObject('unmanaged', () => this.parentClosed(parent), this);
    if (this.shown.has(owner)) this.waiting.set(owner, [...this.waiting.get(owner) ?? [], alert]);
    else this.present(owner, alert);
  }

  private present(owner: Owner, alert: Meta.Alert): void {
    const answer = (reply: Answer) => {
      if (reply) alert.choose(reply.index, reply.field);
      else alert.cancel();
      this.next(owner);
    };
    if (owner instanceof Meta.Window) {
      this.shown.set(owner, { alert, ui: new SheetAlert(alert, owner, answer) });
      return;
    }
    const app = appOf(alert);
    const ui = new StandaloneAlert(alert, app, answer);
    this.shown.set(owner, { alert, ui });
    if (app) alertingApps.add(app, () => ui.focus());
  }

  private next(owner: Owner): void {
    this.finish(owner);
    const [following, ...rest] = this.waiting.get(owner) ?? [];
    if (rest.length) this.waiting.set(owner, rest);
    else this.waiting.delete(owner);
    if (following) this.present(owner, following);
    else if (owner instanceof Meta.Window) owner.disconnectObject(this);
  }

  private finish(owner: Owner): void {
    const shown = this.shown.get(owner);
    if (!shown) return;
    this.shown.delete(owner);
    shown.alert.disconnectObject(this);
    shown.ui.close();
    if (shown.ui instanceof StandaloneAlert) {
      const app = appOf(shown.alert);
      if (app) alertingApps.remove(app);
    }
  }

  private dismissed(owner: Owner, alert: Meta.Alert): void {
    if (this.shown.get(owner)?.alert === alert) {
      this.next(owner);
      return;
    }
    alert.disconnectObject(this);
    this.waiting.set(owner, (this.waiting.get(owner) ?? []).filter(waiting => waiting !== alert));
  }

  private parentClosed(parent: Meta.Window): void {
    for (const alert of this.waiting.get(parent) ?? []) {
      alert.disconnectObject(this);
      alert.cancel();
    }
    this.waiting.delete(parent);
    this.shown.get(parent)?.alert.cancel();
    this.finish(parent);
    parent.disconnectObject(this);
  }
}
