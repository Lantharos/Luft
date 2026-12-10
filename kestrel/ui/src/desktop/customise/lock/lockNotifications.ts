import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { KESTREL, NOTIFICATIONS, settingsOf } from '../look/settings.js';
import { column } from '../pictures.js';
import { SwitchRow } from '../rows.js';
import type { Options } from '../selection/selection.js';

/** Whether notifications show on the lock screen, and whether they show what they say. */
export class LockNotifications implements Options {
  readonly actor: St.BoxLayout;
  private readonly notifications = settingsOf(NOTIFICATIONS);
  private readonly kestrel = settingsOf(KESTREL);
  private readonly shown = new SwitchRow(t('customise-lock-notifications'), () => this.notifications.get_boolean('show-in-lock-screen'),
    on => this.notifications.set_boolean('show-in-lock-screen', on));
  private readonly content = new SwitchRow(t('customise-lock-notification-content'), () => this.kestrel.get_boolean('lock-screen-content'),
    on => this.kestrel.set_boolean('lock-screen-content', on));

  constructor() {
    this.actor = column(this.shown.actor, this.content.actor);
    this.actor.add_style_class_name('kestrel-customise-rows');
    this.sync();
  }

  sync(): void {
    this.shown.sync();
    this.content.sync();
    this.content.actor.visible = this.notifications.get_boolean('show-in-lock-screen');
  }
}
