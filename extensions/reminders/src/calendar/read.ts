import { addDays, type Day, dayOf, makeDay, partsOf } from '../model/days.js';
import { firstFrom, following } from '../model/repeats.js';
import type { Kind, Repeat, When } from '../model/types.js';
import { property, type Property, unescaped, unfolded } from './lines.js';
import { WEEKDAY_CODES } from './write.js';

const YEARLY_DAY = /\b(?:birthday|anniversary)\b/i;
const UNITS: Record<string, Repeat['unit']> = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' };
const STAMP = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/;
const COMPONENTS_PER_PAUSE = 200;

/** One reminder found in a calendar file. */
export interface Found {
  uid: string | null;
  title: string;
  kind: Kind;
  when: When | null;
  repeat: Repeat | null;
  headsUp: number;
}

export interface Reading {
  found: Found[];
  /** Past events, finished tasks and what a file doesn't describe well enough. */
  skipped: number;
  /** Those found whose repeat Reminders can't follow, so they come once. */
  once: number;
}

function zoneOffset(at: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at);
  const part = (type: string) => Number(parts.find(found => found.type === type)!.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second')) - Math.floor(at / 1000) * 1000;
}

function inZone(wall: number, zone: string): number | null {
  try {
    return wall - zoneOffset(wall - zoneOffset(wall, zone), zone);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

const localWhen = (at: number): When => ({ day: dayOf(at), time: new Date(at).toTimeString().slice(0, 5) });

/** Local time for a date in a file: as written when it's floating, converted when it names UTC or another zone. */
function whenOf({ value, params }: Property): When | null {
  const stamp = STAMP.exec(value);
  if (!stamp) return null;
  const [, year, month, day, hours, minutes, seconds, utc] = stamp;
  const date = makeDay(Number(year), Number(month), Number(day));
  if (!hours) return { day: date, time: null };
  const wall = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
  const zone = params.get('TZID');
  const at = utc ? wall : zone ? inZone(wall, zone) : null;
  return at === null ? { day: date, time: `${hours}:${minutes}` } : localWhen(at);
}

const REPEAT_PARTS = new Set(['FREQ', 'INTERVAL', 'UNTIL', 'COUNT', 'WKST', 'BYDAY', 'BYMONTHDAY', 'BYMONTH']);
const INTERVAL = /^0*[1-9]\d{0,2}$/;
const MONTH_DAY = /^(?:0?[1-9]|[12]\d|3[01])$/;
/** A repeat counted past these goes on without an end. */
const MOST_COUNTED = 10_000;
const LAST_COUNTED: Day = '9000-01-01';

function weekdaysOf(codes: string): number[] | null {
  const weekdays = codes.split(',').map(code => WEEKDAY_CODES.indexOf(code));
  return weekdays.includes(-1) ? null : weekdays;
}

/** How a rule repeats, or `null` for one that `Repeat` can't say. */
function patternOf(parts: Map<string, string>, start: Day): Repeat | null {
  const unit = UNITS[parts.get('FREQ') ?? ''];
  const interval = parts.get('INTERVAL') ?? '1';
  if (!unit || !INTERVAL.test(interval) || [...parts.keys()].some(part => !REPEAT_PARTS.has(part))) return null;
  const every = Number(interval);
  const byDay = parts.get('BYDAY');
  const monthDay = parts.get('BYMONTHDAY');
  const months = parts.get('BYMONTH');
  if (months && (unit !== 'year' || Number(months) !== partsOf(start).month)) return null;
  if (byDay && monthDay) return null;
  if (byDay) {
    if (unit === 'month') {
      const nth = /^\+?(-1|[1-4])([A-Z]{2})$/.exec(byDay);
      return nth && { unit, every, nth: { week: Number(nth[1]), weekday: WEEKDAY_CODES.indexOf(nth[2]!) } };
    }
    const weekdays = weekdaysOf(byDay);
    if (!weekdays || unit === 'year' || (unit === 'day' && every > 1)) return null;
    return { unit: 'week', every, weekdays };
  }
  if (!monthDay) return { unit, every };
  if (unit === 'month' && monthDay === '-1') return { unit, every, date: 31 };
  if (!MONTH_DAY.test(monthDay)) return null;
  const date = Number(monthDay);
  return unit === 'month' || (unit === 'year' && months && date === partsOf(start).day) ? { unit, every, date } : null;
}

function lastDay(repeat: Repeat, parts: Map<string, string>, start: When): Day | null {
  const until = parts.get('UNTIL');
  if (until) {
    const last = whenOf({ name: 'UNTIL', params: new Map(), value: until });
    if (!last) return null;
    return last.time && start.time && last.time < start.time ? addDays(last.day, -1) : last.day;
  }
  const count = Number(parts.get('COUNT'));
  if (!count || count > MOST_COUNTED) return null;
  let day = start.day;
  for (let counted = 1; counted < count; counted++) {
    day = following(repeat, day)!;
    if (day > LAST_COUNTED) return null;
  }
  return day;
}

function repeatOf(value: string, start: When): Repeat | null {
  const parts = new Map(value.split(';').map(part => part.split('=') as [string, string]));
  const repeat = patternOf(parts, start.day);
  if (!repeat) return null;
  const until = lastDay(repeat, parts, start);
  return until ? { ...repeat, until } : repeat;
}

/** Moves a repeat that started long ago up to its next occurrence from today on, without ringing for the ones before. */
function caughtUp(repeat: Repeat, when: When, today: Day): When | null {
  let day: Day | null = firstFrom(repeat, when.day);
  while (day && day < today) day = following(repeat, day);
  return day ? { ...when, day } : null;
}

const daysAhead = (trigger: string) => Number(/^-P(\d+)D/.exec(trigger)?.[1] ?? /^-P(\d+)W/.exec(trigger)?.[1] ?? 0) * (trigger.includes('W') ? 7 : 1);

function kindOf(title: string, props: Map<string, Property>, name: string): Kind {
  const own = props.get('X-LUFT-KIND')?.value;
  if (own === 'reminder' || own === 'birthday' || own === 'goal') return own;
  if (YEARLY_DAY.test(title) || /BIRTHDAY/i.test(props.get('CATEGORIES')?.value ?? '')) return 'birthday';
  return name === 'VTODO' && props.has('DUE') ? 'goal' : 'reminder';
}

function foundIn(name: string, props: Map<string, Property>, headsUp: number, today: Day): { reminder: Found; once: boolean } | null {
  const summary = props.get('SUMMARY');
  if (!summary || props.get('STATUS')?.value === 'COMPLETED' || props.has('COMPLETED') || props.get('STATUS')?.value === 'CANCELLED') return null;
  const title = unescaped(summary.value).trim();
  const start = props.get('DTSTART') ?? props.get('DUE');
  const written = start ? whenOf(start) : null;
  if (start && !written) return null;
  const rule = written && props.get('RRULE')?.value;
  const kind = kindOf(title, props, name);
  const repeat = rule ? repeatOf(rule, written) : kind === 'birthday' && written ? { unit: 'year', every: 1 } as const : null;
  const when = written && repeat ? caughtUp(repeat, written, today) : written;
  if (written && !when) return null;
  if (name === 'VEVENT' && when && when.day < today) return null;
  return { reminder: { uid: props.get('UID')?.value ?? null, title, kind, when, repeat, headsUp }, once: !!rule && !repeat };
}

const pause = (wait: () => Promise<void>, count: number) => (count % COMPONENTS_PER_PAUSE ? Promise.resolve() : wait());

/** Reads a calendar file, stopping for `wait` every so often, so a file with years of events doesn't hold up the desktop. */
export async function readCalendar(text: string, now: number, wait: () => Promise<void>): Promise<Reading> {
  const today = dayOf(now);
  const found: Found[] = [];
  let skipped = 0;
  let once = 0;
  let open: string | null = null;
  let props = new Map<string, Property>();
  let alarm = false;
  let headsUp = 0;
  for (const line of unfolded(text)) {
    const prop = property(line);
    if (prop.name === 'BEGIN' && (prop.value === 'VEVENT' || prop.value === 'VTODO')) {
      open = prop.value;
      props = new Map();
      headsUp = 0;
    } else if (prop.name === 'BEGIN' && prop.value === 'VALARM') {
      alarm = true;
    } else if (prop.name === 'END' && prop.value === 'VALARM') {
      alarm = false;
    } else if (prop.name === 'END' && prop.value === open) {
      const read = foundIn(open, props, headsUp, today);
      if (read) found.push(read.reminder);
      else skipped++;
      if (read?.once) once++;
      open = null;
      await pause(wait, found.length + skipped);
    } else if (open && alarm) {
      if (prop.name === 'TRIGGER') headsUp = Math.max(headsUp, daysAhead(prop.value));
    } else if (open && !props.has(prop.name)) {
      props.set(prop.name, prop);
    }
  }
  return { found, skipped, once };
}
