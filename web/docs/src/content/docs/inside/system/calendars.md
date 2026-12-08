---
title: Calendars
description: How Luft keeps calendars from accounts, subscriptions and extensions, and how the desktop reads them.
sidebar:
  order: 10.5
---

Luft has one calendar layer. Accounts and subscriptions bring calendars into a session service, Kestrel keeps their events in memory beside the calendars extensions provide, and the notification center, reminders and extensions all read that one store. [Calendars](/desktop/calendars/) is what people see.

## The service

`luft-calendar`, in `services/calendar`, owns `com.lantharos.Calendar1` on the session bus. It starts when Kestrel or Settings first asks for it and admits only those two.

| Method | Does |
| --- | --- |
| `Calendars()` | Every calendar as JSON: `id`, `title`, `color`, `shown`, `writable`, `source` and the last `problem` |
| `Events(start, end)` | Occurrences of shown calendars overlapping `start` to `end`, in milliseconds since 1970 |
| `CreateEvent(calendar, event)`, `UpdateEvent(id, event)`, `DeleteEvent(id)` | Change events on writable calendars |
| `ChangeCalendar(calendar, change)` | Its title, color, or whether it shows |
| `Subscribe(url, title)`, `RemoveCalendar(calendar)` | Add or remove an `.ics` subscription |
| `Refresh()` | Bring everything up to date now |

It emits `Changed` whenever calendars or events change. Each occurrence of a repeating event is an event of its own with an id of the calendar, its start and the event's UID, so `UpdateEvent` on an occurrence moves the whole series by as much as that occurrence moved, and `DeleteEvent` on one adds an exception to the series.

## Where calendars come from

| Source | How |
| --- | --- |
| On this computer | A calendar kept in `~/.local/share/luft-calendar/local.json` |
| iCloud, Nextcloud, Google and any CalDAV server | CalDAV: the account's principal, its calendar home and each calendar in it; then the collection's sync token or ctag, the ETags of what changed, and the changed objects fetched 100 at a time |
| OneDrive | Microsoft Graph, through `calendarView` in UTC |
| Subscriptions | `https://` and `webcal://` addresses, fetched with their ETag |

Account credentials stay in `luft-accounts`. The calendar service asks it through `com.lantharos.Accounts1.Calendars`, which admits only `/usr/libexec/luft-calendar` and hands the password or a fresh access token over a pipe, never in a message on the bus. Each account chooses what it's used for, files, calendars or both, and an iCloud account needs an app-specific password for calendars, kept in its keyring entry beside the Apple Account sign-in.

Everything fetched is cached in `~/.cache/luft-calendar`, so events show while offline. Accounts are brought up to date every 15 minutes and subscriptions every hour, and both right away when the network comes back, after the computer wakes, and when accounts change. A calendar that couldn't be reached keeps what it had and says why in `problem`.

## Time zones and repeats

Events are parsed from iCalendar in the service. Times with a `TZID` use the IANA zone, with Outlook's Windows zone names and vendor prefixes mapped to it; floating times and all-day events are local. Repeats follow `RRULE`, `RDATE`, `EXDATE` and overridden occurrences, and cancelled ones are left out. Alarms become `alerts`, the times to remind people, in milliseconds since 1970.

## In Kestrel

`kestrel/ui/src/shared/calendar` holds the store. `calendarEvents()` returns the one `CalendarEvents`, which loads a window from two months back to a year ahead, grows it when asked about days outside it, and emits `changed`.

```ts
interface CalendarEvent {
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
```

`between(start, end)` and `upcoming(from, limit)` answer synchronously from memory, soonest first. `provide(calendar)` adds a calendar of Kestrel's own until the returned function is called; extensions' calendars go in this way. The notification center marks days that have events and lists the picked day's events under the calendar, and `CalendarReminders` raises a notification at each alert time, including the ones that fell while the computer slept. A `joinUrl` is the first meeting link found in an event's location, URL or description, such as Google Meet, Zoom or Teams.

## For extensions

The `calendar` permission gives `calendar`: `calendars()`, `events(start, end)`, `onChanged(changed)` and `provide({ title, color, events })`, which shows a calendar of the extension's own until it's disposed. [The extension API](/build/extensions/api/#calendar) has the details.
