import GLib from 'gi://GLib';
import St from 'gi://St';

import * as KestrelUi from '../../kestrelUi.js';
import { formatLongDate, formatTime } from '../../shared/time/dateUtils.js';
import { WallClock } from '../../shared/time/wallClock.js';

const WIDEST_HOURS = [10, 22];

export class MonumentClock {
  readonly time = new St.Label({ name: 'kestrel-lock-time', style_class: 'kestrel-lock-time' });
  readonly date = new St.Label({ name: 'kestrel-lock-date', style_class: 'kestrel-lock-date' });
  widestTimes: string[] = [];
  private readonly wallClock = new WallClock((now: GLib.DateTime, clock: WallClock) => this.update(now, clock));

  constructor() {
    KestrelUi.localized(this.time, () => this.update(GLib.DateTime.new_now_local(), this.wallClock));
    this.time.connect('destroy', () => this.wallClock.destroy());
  }

  private update(now: GLib.DateTime, clock: WallClock): void {
    const format = { twelveHour: clock.twelveHour, seconds: clock.showSeconds };
    this.widestTimes = WIDEST_HOURS.map(hour => formatTime(GLib.DateTime.new_local(2000, 1, 1, hour, 58, 58), format));
    this.time.text = formatTime(now, format);
    this.date.text = formatLongDate(now);
  }
}
