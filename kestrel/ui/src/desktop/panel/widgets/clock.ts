import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import { WallClock } from '../../../shared/time/wallClock.js';

import { onLocaleChanged } from '../../../shared/i18n/index.js';
import { dateText, narrowText, timeText } from './clockText.js';

export class PanelClock {
  readonly actor = new St.Label({ style_class: 'kestrel-clock', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  private readonly clock: WallClock;
  private readonly forgetLocale = onLocaleChanged(() => this.refresh());
  private narrow = false;
  private room: Clutter.Actor | null = null;
  private roomResized = 0;

  constructor(private readonly timeOnly = false) {
    this.actor.clutter_text.set_line_alignment(Pango.Alignment.RIGHT);
    this.actor.connect('style-changed', () => this.restack());
    this.actor.connect('parent-set', () => this.watchRoom());
    this.clock = new WallClock((now, clock) => this.update(now, clock));
  }

  setNarrow(narrow: boolean): void {
    if (narrow === this.narrow) return;
    this.narrow = narrow;
    this.refresh();
  }

  destroy(): void {
    this.room?.disconnect(this.roomResized);
    this.clock.destroy();
    this.forgetLocale();
  }

  private watchRoom(): void {
    this.room?.disconnect(this.roomResized);
    this.room = this.actor.get_parent();
    this.roomResized = this.room?.connect('notify::width', () => this.restack()) ?? 0;
    this.restack();
  }

  private restack(): void {
    if (this.narrow) this.refresh();
  }

  private fits(line: string): boolean {
    const layout = this.actor.create_pango_layout(line);
    layout.set_font_description(Pango.FontDescription.from_string(this.actor.clutter_text.font_name));
    return layout.get_pixel_size()[0] <= (this.room?.width ?? 0);
  }

  private refresh(): void {
    this.update(GLib.DateTime.new_now_local(), this.clock);
  }

  private update(now: GLib.DateTime, clock: WallClock): void {
    const weekday = clock.settings.get_boolean('clock-show-weekday');
    const time = timeText(now, clock.twelveHour, clock.showSeconds);
    const text = this.timeOnly ? time
      : this.narrow ? narrowText(now, clock.twelveHour, clock.showSeconds, weekday, line => this.fits(line))
      : `${dateText(now, weekday)}\n${time}`;
    if (this.actor.text !== text) this.actor.text = text;
  }
}
