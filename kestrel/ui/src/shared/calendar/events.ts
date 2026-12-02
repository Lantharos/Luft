import GLib from 'gi://GLib';

import * as Signals from '../../core/runtime/signals.js';
import { t } from '../i18n/index.js';
import * as service from './service.js';

const DAY_MS = 86_400_000;
const LOADED_BEHIND_DAYS = 62;
const LOADED_AHEAD_DAYS = 400;

export interface CalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  color: string;
  location?: string;
  joinUrl?: string;
}

export interface CalendarInfo {
  id: string;
  title: string;
  color: string;
  writable: boolean;
}

/** A calendar something in Kestrel brings itself, such as an extension's. */
export interface ProvidedCalendar {
  readonly info: CalendarInfo;
  readonly events: readonly CalendarEvent[];
}

/** When to remind people of an event. */
export interface CalendarAlert {
  at: Date;
  event: CalendarEvent;
}

interface Range {
  start: number;
  end: number;
}

const overlaps = (event: CalendarEvent, start: number, end: number) => event.start.getTime() < end && event.end.getTime() > start;
const byStart = (a: CalendarEvent, b: CalendarEvent) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime();

function around(time: number): Range {
  const day = new Date(time);
  const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  return { start: midnight - LOADED_BEHIND_DAYS * DAY_MS, end: midnight + LOADED_AHEAD_DAYS * DAY_MS };
}

/**
 * Every event Kestrel shows, from the calendar service and from what Kestrel's extensions provide, kept in memory so
 * surfaces read them without waiting. It holds a window of days around today, loads more when asked about days outside
 * it, and emits `changed` whenever what it holds changed.
 */
export class CalendarEvents extends Signals.EventEmitter {
  private fromService: CalendarEvent[] = [];
  private serviceAlerts: CalendarAlert[] = [];
  private serviceCalendars: CalendarInfo[] = [];
  private readonly provided = new Set<ProvidedCalendar>();
  private merged: CalendarEvent[] | null = null;
  private loaded: Range | null = null;
  private wanted: Range = around(Date.now());
  private loading = false;
  private loadAgain = false;
  private pendingLoad = 0;

  constructor() {
    super();
    service.watch(() => this.reload());
  }

  /** Events that overlap `start` to `end`, soonest first. */
  between(start: Date, end: Date): CalendarEvent[] {
    const from = start.getTime();
    const to = end.getTime();
    this.cover(from, to);
    return this.all().filter(event => overlaps(event, from, to));
  }

  /** The next `limit` events that haven't ended by `from`, soonest first. */
  upcoming(from: Date, limit: number): CalendarEvent[] {
    const after = from.getTime();
    this.cover(after, after + DAY_MS);
    const found: CalendarEvent[] = [];
    for (const event of this.all()) {
      if (event.end.getTime() <= after) continue;
      found.push(event);
      if (found.length === limit) break;
    }
    return found;
  }

  /** Alerts that fall after `after` and up to `until`, soonest first. */
  alerts(after: Date, until: Date): CalendarAlert[] {
    const from = after.getTime();
    const to = until.getTime();
    return this.serviceAlerts.filter(({ at }) => at.getTime() > from && at.getTime() <= to);
  }

  /** The first alert after `after`, if one is loaded. */
  nextAlert(after: Date): CalendarAlert | undefined {
    const from = after.getTime();
    return this.serviceAlerts.find(({ at }) => at.getTime() > from);
  }

  calendars(): CalendarInfo[] {
    return [...this.serviceCalendars, ...[...this.provided].map(calendar => calendar.info)];
  }

  /** Adds a calendar's events until the returned function takes them away again; `refresh` after they change. */
  provide(calendar: ProvidedCalendar): () => void {
    this.provided.add(calendar);
    this.refresh();
    return () => {
      this.provided.delete(calendar);
      this.refresh();
    };
  }

  refresh(): void {
    this.merged = null;
    this.emit('changed');
  }

  private all(): CalendarEvent[] {
    this.merged ??= [...this.fromService, ...[...this.provided].flatMap(calendar => calendar.events)].sort(byStart);
    return this.merged;
  }

  private cover(start: number, end: number): void {
    if (start >= this.wanted.start && end <= this.wanted.end) return;
    this.wanted = { start: Math.min(this.wanted.start, start), end: Math.max(this.wanted.end, end) };
    this.pendingLoad ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this.pendingLoad = 0;
      void this.load();
      return GLib.SOURCE_REMOVE;
    });
  }

  private reload(): void {
    const today = around(Date.now());
    const kept = this.loaded ?? today;
    this.wanted = { start: Math.min(kept.start, today.start), end: Math.max(kept.end, today.end) };
    void this.load();
  }

  private async load(): Promise<void> {
    if (this.loading) {
      this.loadAgain = true;
      return;
    }
    this.loading = true;
    const range = this.wanted;
    try {
      const [calendars, events] = await Promise.all([service.calendars(), service.events(range.start, range.end)]);
      const colors = new Map(calendars.map(calendar => [calendar.id, calendar.color]));
      this.serviceCalendars = calendars.filter(calendar => calendar.shown)
        .map(({ id, title, color, writable }) => ({ id, title: title || t('calendar-personal'), color, writable }));
      const alerts: CalendarAlert[] = [];
      this.fromService = events.map(({ alerts: times, ...fields }) => {
        const event = { ...fields, start: new Date(fields.start), end: new Date(fields.end), color: colors.get(fields.calendarId) ?? '' };
        for (const at of times) alerts.push({ at: new Date(at), event });
        return event;
      });
      this.serviceAlerts = alerts.sort((a, b) => a.at.getTime() - b.at.getTime());
      this.loaded = range;
      this.refresh();
    } catch (error) {
      console.warn(`Calendar events are unavailable: ${error}`);
    }
    this.loading = false;
    if (!this.loadAgain) return;
    this.loadAgain = false;
    void this.load();
  }
}

let shared: CalendarEvents | null = null;

/** The one store of calendar events, loading them from the calendar service the first time it's asked for. */
export function calendarEvents(): CalendarEvents {
  shared ??= new CalendarEvents();
  return shared;
}
