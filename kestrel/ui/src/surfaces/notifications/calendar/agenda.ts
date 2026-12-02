import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import type { CalendarEvent } from '../../../shared/calendar/events.js';
import { openUri } from '../../../shared/apps/launch.js';
import { t } from '../../../shared/i18n/index.js';
import { hoursOf } from './eventTime.js';

const label = (text: string, styleClass: string) => {
  const created = new St.Label({ text, style_class: styleClass, x_expand: true });
  created.clutter_text.ellipsize = Pango.EllipsizeMode.END;
  return created;
};

/** The events of the day picked in the calendar, under it. */
export class Agenda {
  private readonly list = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'kestrel-calendar-agenda' });
  readonly actor = new St.ScrollView({
    style_class: 'kestrel-calendar-agenda-scroll', hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, visible: false,
  });
  private shown = '';

  constructor(private readonly close: () => void) {
    this.actor.child = this.list;
  }

  /** Lists `events` on `day`, and says whether that changed what's listed. */
  show(day: Date, events: readonly CalendarEvent[]): boolean {
    const key = `${day.toDateString()}|${events.map(event => `${event.id}|${event.title}|${event.start.getTime()}|${event.end.getTime()}|${event.color}`).join('|')}`;
    if (key === this.shown) return false;
    this.shown = key;
    this.list.destroy_all_children();
    for (const event of events) this.list.add_child(this.row(event, day));
    this.actor.visible = events.length > 0;
    return true;
  }

  private row(event: CalendarEvent, day: Date): St.Widget {
    const row = new St.BoxLayout({ style_class: 'kestrel-calendar-event' });
    const color = new St.Widget({ style_class: 'kestrel-calendar-event-color', y_expand: true });
    color.set_style(`background-color: ${event.color};`);
    row.add_child(color);
    const text = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, x_expand: true, y_align: Clutter.ActorAlign.CENTER });
    text.add_child(label(event.title, 'kestrel-calendar-event-title'));
    text.add_child(label([hoursOf(event, day), event.location].filter(Boolean).join(' · '), 'kestrel-calendar-event-when'));
    row.add_child(text);
    const joinUrl = event.joinUrl;
    if (joinUrl) {
      const join = new St.Button({ style_class: 'kestrel-text-button kestrel-calendar-join', label: t('calendar-join'), can_focus: true, y_align: Clutter.ActorAlign.CENTER });
      join.connect('clicked', () => {
        this.close();
        openUri(joinUrl);
      });
      row.add_child(join);
    }
    return row;
  }
}
