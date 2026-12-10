import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { formatTime } from '../../../shared/time/dateUtils.js';
import { iconButton } from '../pictures.js';

const STEP = 0.5;

const timeAt = (hours: number) => formatTime(GLib.DateTime.new_utc(2000, 1, 1, Math.floor(hours), Math.round((hours % 1) * 60), 0));

/** A time of day moved back or forward half an hour at a time. */
export class HourStepper {
  readonly actor = new St.BoxLayout({ style_class: 'kestrel-customise-hour', x_expand: true });
  private readonly time = new St.Label({ style_class: 'kestrel-customise-hour-time', y_align: Clutter.ActorAlign.CENTER });
  private hours = 0;

  constructor(label: string, private readonly changed: (hours: number) => void) {
    this.actor.add_child(new St.Label({ text: label, x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
    this.actor.add_child(iconButton('go-previous-symbolic', t('customise-earlier'), () => this.step(-STEP)));
    this.actor.add_child(this.time);
    this.actor.add_child(iconButton('go-next-symbolic', t('customise-later'), () => this.step(STEP)));
  }

  sync(hours: number): void {
    this.hours = hours;
    this.time.text = timeAt(hours);
  }

  private step(by: number): void {
    this.sync((Math.round(this.hours / STEP) * STEP + by + 24) % 24);
    this.changed(this.hours);
  }
}
