import GLib from 'gi://GLib';

import * as Main from '../../../core/main.js';
import { type CalendarAlert, calendarEvents } from '../../../shared/calendar/events.js';
import { openUri } from '../../../shared/apps/launch.js';
import { localized, t } from '../../../shared/i18n/index.js';
import { getLoginManager } from '../../../session/actions/loginManager.js';
import * as MessageTray from '../tray/messageTray.js';
import { whenFrom } from './eventTime.js';

const LONGEST_WAIT_SECONDS = 6 * 60 * 60;

/** Raises a notification at each calendar event's alert time, including the ones that fell while the computer slept. */
export class CalendarReminders {
  private readonly events = calendarEvents();
  private readonly changed = this.events.connect('changed', () => this.plan());
  private readonly woke = getLoginManager().connect('prepare-for-sleep', (_manager, sleeping: boolean) => { if (!sleeping) this.ring(); });
  private checkedUntil = new Date();
  private timer = 0;
  private source: MessageTray.Source | null = null;

  constructor() {
    this.plan();
  }

  private ring(): void {
    const now = new Date();
    for (const alert of this.events.alerts(this.checkedUntil, now)) this.remind(alert, now);
    this.checkedUntil = now;
    this.plan();
  }

  private plan(): void {
    if (this.timer) GLib.source_remove(this.timer);
    const next = this.events.nextAlert(this.checkedUntil);
    const wait = next ? Math.max(0, Math.ceil((next.at.getTime() - Date.now()) / 1000)) : LONGEST_WAIT_SECONDS;
    this.timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, Math.min(wait, LONGEST_WAIT_SECONDS), () => {
      this.timer = 0;
      this.ring();
      return GLib.SOURCE_REMOVE;
    });
  }

  private remind({ event }: CalendarAlert, now: Date): void {
    const source = this.notificationSource();
    const body = [whenFrom(event, now), event.location].filter(Boolean).join('\n');
    const notification = new MessageTray.Notification({ source, title: event.title, body });
    const joinUrl = event.joinUrl;
    if (joinUrl) notification.addAction(t('calendar-join'), () => openUri(joinUrl));
    source.addNotification(notification);
  }

  private notificationSource(): MessageTray.Source {
    if (this.source) return this.source;
    const source = new MessageTray.Source({ iconName: 'x-office-calendar-symbolic' });
    localized(source, () => (source.title = t('calendar-source')));
    source.connect('destroy', () => (this.source = null));
    Main.messageTray.add(source);
    this.source = source;
    return source;
  }

  destroy(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.events.disconnect(this.changed);
    getLoginManager().disconnect(this.woke);
    this.source?.destroy();
  }
}
