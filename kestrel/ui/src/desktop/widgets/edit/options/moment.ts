import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { calendarEvents } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { dayOf, formatter, startOfDay, timeOf } from '../../core/format.js';
import type { OptionField } from '../../core/types.js';
import type { Target } from '../../kinds/plans/countdown.js';
import type { FieldEditor } from './field.js';

const EVENTS_OFFERED = 5;
const STEP_MINUTES = 30;
const DAY_HOURS = 24;

function stepper(text: () => string, step: (by: number) => void, name: string): { actor: St.BoxLayout; refresh(): void } {
  const shown = new St.Label({ style_class: 'kestrel-widgets-stepper-value', x_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  const arrow = (icon: string, by: number, label: string) => {
    const button = new St.Button({ style_class: 'kestrel-widgets-stepper-arrow', child: new St.Icon({ icon_name: icon, icon_size: 16 }), can_focus: true, accessible_name: label });
    button.connect('clicked', () => {
      step(by);
      refresh();
    });
    return button;
  };
  const actor = new St.BoxLayout({ style_class: 'kestrel-widgets-stepper', x_expand: true, accessible_name: name });
  actor.add_child(arrow('go-previous-symbolic', -1, t('widgets-earlier')));
  actor.add_child(shown);
  actor.add_child(arrow('go-next-symbolic', 1, t('widgets-later')));
  const refresh = () => (shown.text = text());
  refresh();
  return { actor, refresh };
}

/** When a countdown ends: one of the coming events, which it then follows if it moves, or a day and time. */
export const momentField: FieldEditor<Extract<OptionField, { type: 'moment' }>> = (field, options, changed) => {
  const stored = options[field.key] as Target | null;
  const tomorrow = startOfDay(new Date(Date.now() + DAY_HOURS * 3_600_000));
  let date = new Date(stored?.date ?? tomorrow.getTime() + 9 * 3_600_000);
  let eventId = stored?.eventId;
  const box = new St.BoxLayout({ style_class: 'kestrel-widgets-option-list', orientation: Clutter.Orientation.VERTICAL, x_expand: true });
  const checks = new Map<string, St.Icon>();
  const paint = () => {
    for (const [id, check] of checks) check.opacity = id === eventId ? 255 : 0;
  };
  const keep = (target: Target) => {
    eventId = target.eventId;
    date = new Date(target.date);
    paint();
    changed({ [field.key]: target });
  };
  for (const event of calendarEvents().upcoming(new Date(), EVENTS_OFFERED)) {
    const check = new St.Icon({ icon_name: 'object-select-symbolic', icon_size: 16 });
    checks.set(event.id, check);
    const texts = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, x_expand: true });
    texts.add_child(new St.Label({ text: event.title }));
    texts.add_child(new St.Label({ style_class: 'kestrel-widgets-option-quiet', text: `${dayOf(event.start)}, ${timeOf(event.start)}` }));
    const row = new St.BoxLayout({ style_class: 'kestrel-widgets-option-row', x_expand: true });
    row.add_child(texts);
    row.add_child(check);
    const button = new St.Button({ style_class: 'kestrel-widgets-option-item', child: row, can_focus: true, x_expand: true, accessible_name: event.title });
    button.connect('clicked', () => keep({ title: event.title, date: event.start.getTime(), eventId: event.id }));
    box.add_child(button);
  }
  const own = (moved: (next: Date) => void) => {
    const next = new Date(date);
    moved(next);
    keep({ title: '', date: next.getTime() });
  };
  const day = stepper(() => formatter({ weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(date),
    by => own(next => next.setDate(next.getDate() + by)), t('widgets-countdown-day'));
  const time = stepper(() => timeOf(date), by => own(next => next.setMinutes(next.getMinutes() + by * STEP_MINUTES)), t('widgets-countdown-time'));
  const steppers = new St.BoxLayout({ style_class: 'kestrel-widgets-steppers', x_expand: true });
  steppers.add_child(day.actor);
  steppers.add_child(time.actor);
  box.add_child(steppers);
  paint();
  return box;
};
