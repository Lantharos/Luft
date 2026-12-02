import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as KestrelUi from '../../kestrelUi.js';
import { formatHourMinute, formatLongDate, formatTime } from '../../shared/time/dateUtils.js';
import { WallClock } from '../../shared/time/wallClock.js';
import { STACKED_LINE_HEIGHT, type Face } from './faces.js';

const WIDEST_HOURS = [10, 22];

export class MonumentClock {
  readonly time = new St.Label({ name: 'kestrel-lock-time', style_class: 'kestrel-lock-time' });
  readonly date = new St.Label({ name: 'kestrel-lock-date', style_class: 'kestrel-lock-date' });
  widestTimes: string[] = [];
  private stacked = false;
  private readonly wallClock = new WallClock((now: GLib.DateTime, clock: WallClock) => this.update(now, clock));

  constructor() {
    KestrelUi.localized(this.time, () => this.refresh());
    this.time.connect_after('style-changed', () => this.spaceLines());
    this.time.connect('destroy', () => this.wallClock.destroy());
  }

  set face({ stacked }: Face) {
    if (this.stacked === stacked) return;
    this.stacked = stacked;
    this.spaceLines();
    this.refresh();
  }

  private refresh(): void {
    this.update(GLib.DateTime.new_now_local(), this.wallClock);
  }

  private spaceLines(): void {
    if (!this.stacked) return;
    const attributes = this.time.clutter_text.get_attributes() ?? new Pango.AttrList();
    attributes.insert(Pango.attr_line_height_new(STACKED_LINE_HEIGHT));
    this.time.clutter_text.set_attributes(attributes);
  }

  sample({ stacked }: Face): string {
    return this.format(GLib.DateTime.new_now_local(), this.wallClock, stacked);
  }

  private format(time: GLib.DateTime, clock: WallClock, stacked = this.stacked): string {
    if (stacked) return formatHourMinute(time, { twelveHour: clock.twelveHour }).join('\n');
    return formatTime(time, { twelveHour: clock.twelveHour, seconds: clock.showSeconds });
  }

  private update(now: GLib.DateTime, clock: WallClock): void {
    this.widestTimes = WIDEST_HOURS.map(hour => this.format(GLib.DateTime.new_local(2000, 1, 1, hour, 58, 58), clock));
    this.time.text = this.format(now, clock);
    this.date.text = formatLongDate(now);
  }
}
