import type { Disposable } from '../types.js';

/**
 * People's calendars: from online accounts, subscriptions, this computer, and other extensions. Times are milliseconds
 * since 1970, and an all-day event runs from local midnight to the next.
 */
export interface Calendar {
  /** The calendars people chose to show, this extension's own among them. */
  calendars(): Promise<readonly CalendarInfo[]>;
  /** Events that overlap `start` to `end`, soonest first. Each repeat of a repeating event is an event of its own. */
  events(start: number, end: number): Promise<readonly CalendarEvent[]>;
  /** Runs `changed` when calendars or their events change. */
  onChanged(changed: () => void): Disposable;
  /**
   * Shows a calendar of the extension's own beside people's calendars, in the notification center and wherever else
   * events show, until it's disposed or the extension is turned off.
   */
  provide(calendar: OwnCalendar): ProvidedCalendar;
}

export interface CalendarInfo {
  id: string;
  title: string;
  /** A CSS color, such as `#4f7cff`. */
  color: string;
  writable: boolean;
}

export interface CalendarEvent {
  /** Stays the same for an event, and differs between the repeats of a repeating one. */
  id: string;
  calendarId: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  /** The calendar's color. */
  color: string;
  location?: string;
  /** The address of the online meeting the event links to, when it has one. */
  joinUrl?: string;
}

export interface OwnCalendar {
  title: string;
  /** A CSS color, such as `#4f7cff`. */
  color: string;
  /** Every event to show, each repeat of a repeating one as an event of its own. */
  events: readonly OwnEvent[];
}

export interface OwnEvent {
  /** Unique within the calendar. */
  id: string;
  title: string;
  start: number;
  end: number;
  allDay?: boolean;
  location?: string;
  joinUrl?: string;
}

export interface ProvidedCalendar extends Disposable {
  /** Changes the calendar; events replace the ones shown before. */
  update(changes: Partial<OwnCalendar>): void;
}
