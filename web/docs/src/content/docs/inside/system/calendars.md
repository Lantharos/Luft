---
title: Calendars
description: How Luft keeps calendars from accounts, subscriptions and extensions, and how the desktop reads them.
sidebar:
  order: 10.5
---

Roof shows calendars from accounts and subscriptions alongside calendars that extensions provide. [Calendars](/desktop/calendars/) is what people see.

## The service

`luft-calendar`, in `services/calendar`, owns `com.lantharos.Calendar1` on the session bus. It starts on demand. Roof’s shell and Settings can read and edit calendars. Roof’s extension service can only read them.

| Method | Does |
| --- | --- |
| `Calendars()` | Every calendar as JSON: `id`, `title`, `color`, `shown`, `writable`, `source` and, when it couldn't be brought up to date, the `problem`: `offline`, `unavailable`, `signIn`, `refused`, `gone`, `notCalendar`, `unprotected`, `unreadable` or `failed` |
| `Events(start, end)` | Occurrences of shown calendars overlapping `start` to `end`, in milliseconds since 1970 |
| `CreateEvent(event)` | Adds an event and returns its id |
| `UpdateEvent(id, version, scope, event)` | Changes an event, also to another calendar, and returns the id it has then |
| `DeleteEvent(id, version, scope)` | Deletes an event |
| `ChangeCalendar(calendar, change)` | Its title, color, or whether it shows |
| `CreateCalendar(title, color)` | Adds a calendar on this computer and returns its id |
| `Subscribe(url, title)` | Adds an `.ics` subscription and returns its id |
| `RemoveCalendar(calendar)` | Removes a subscription, or an added calendar on this computer with its events |
| `Refresh()` | Bring everything up to date now |
| `Alerts()` | The alerts that rang and haven't been shown yet: the `id`, `title`, `start`, `end`, `allDay`, `location` and `joinUrl` of their events |
| `AlertShown(id)` | Says that an event's alert was shown |
| `Snooze(id, minutes)` | Rings an event's alert again later |

It emits `Changed` whenever calendars or events change, and `Ringing` when there are alerts to show. Only Roof's shell can use the last three.

## Events

Each occurrence of a repeating event is an event of its own. Besides its `title`, `start`, `end`, `allDay`, `location`, `joinUrl` and `alerts`, it has what an editor needs:

| Field | Holds |
| --- | --- |
| `id` | The calendar, the place in the series and the event's UID. An occurrence that's moved on its own keeps its id |
| `repeat` | `never`, `daily`, `weekly`, `monthly`, `yearly`, or `custom` for any other rule |
| `reminder` | Minutes before the start of the reminder that can be changed, or `null`. An all-day event starts at midnight, so 9:00 that day is `-540`. `alerts` has the others too |
| `access` | `full`, `reminder` for someone else's event, where only the reminder can change, or `none` |
| `version` | Changes when any of the above does |

`CreateEvent` and `UpdateEvent` take the whole event as JSON: `calendarId`, `title`, `start`, `end`, `allDay`, `location`, `repeat` and `reminder`. A new event whose `repeat` is `custom` also has a `rule`, such as `FREQ=WEEKLY;BYDAY=MO,TH`, and can end on a day with `UNTIL=20360307`. An all-day event ends at the midnight after its last day, and a reminder is an event that ends when it starts. `scope` is `one` for just this occurrence or `all` for the whole series.

`version` is the one the event had when it was opened. The service compares what's asked with the event as it was then and changes only what differs, so descriptions, guests, links and other alarms stay. If the event looks different by now, nothing is written and the answer is `Changed`. A change to something the event doesn't show, such as its description, is kept and the edit goes on top of it.

Refusals are named `com.lantharos.Calendar1.Error.` and one of these:

| Error | When |
| --- | --- |
| `Offline` | The server can't be reached |
| `Unavailable` | The server is busy or broken |
| `SignIn` | The account needs signing in to again, or doesn't let Luft change events |
| `ReadOnly` | The calendar or the event can't be changed, also when that's new |
| `Gone` | The event or calendar isn't there anymore |
| `Changed` | The event changed somewhere else since it was opened |
| `Refused` | The server didn't take the change |
| `Unmovable` | The other calendar can't take the event |
| `FixedRepeat` | The series repeats in a way that can't move to that day |
| `NotCalendar` | There's no calendar at the address |
| `Unprotected` | The address doesn't start with `https://` |
| `Unreadable` | The event has no title, ends before it starts, gives one occurrence a repeat of its own, or only one is meant of a series whose rule can't be read |

## How changes are written

On CalDAV, the event's file is changed and put back with `If-Match`, so a file that changed on the server isn't replaced: it's read again and the edit repeated on it, if the event still looks the same. One occurrence becomes an overridden occurrence with a `RECURRENCE-ID`. When a whole series moves, its `BYDAY`, `UNTIL`, `EXDATE`, `RDATE` and overridden occurrences move along, by the clock on the wall, and each exception stays with the same occurrence, counted from the first. After a file is written it's read back for its new ETag.

An event moves to another calendar as a copy that's added there first and deleted here second. When the second step fails, the copy is taken back, so an event is never lost. Moving one with guests would call it off for them, so that's only done within a CalDAV account whose server can move files, which Google's can't.

New events are written in this computer's time zone with its definition. A calendar on this computer is on the drive before a change is answered. If its file can't be read, the calendar says so in `problem` and can't be changed, so nothing is written over it. What people chose for their calendars is in `~/.config/luft/calendars.json`. When that file is damaged, the service keeps it as `calendars.json.damaged` and starts with the defaults.

## Where calendars come from

| Source | How |
| --- | --- |
| On this computer | Personal, which is always there, and the calendars people add, each a file in `~/.local/share/luft-calendar` |
| iCloud, Nextcloud, Google and any CalDAV server | CalDAV: the account's principal, its calendar home and each calendar in it; then the collection's sync token or ctag, the ETags of what changed, and the changed objects fetched 100 at a time |
| Subscriptions | `https://` and `webcal://` addresses, fetched with their ETag |

Account credentials stay in `luft-accounts`. The calendar service asks it through `com.lantharos.Accounts1.Calendars`, which admits only `/usr/libexec/luft-calendar` and hands the password or a fresh access token over a pipe, never in a message on the bus. Each account chooses what it's used for, files, calendars or both, and an iCloud account needs an app-specific password for calendars, kept in its keyring entry beside the Apple Account sign-in.

Everything fetched is cached in `~/.cache/luft-calendar`, so events show while offline. Accounts are brought up to date every 15 minutes and subscriptions every hour, and both right away when the network comes back, after the computer wakes, and when accounts change. Without an account, the service doesn't ask for them again until one is added. The desktop hears `Changed` only when a calendar, an event or a problem is different from before, and once a day, since what it asked for moves along with the date. A calendar that couldn't be reached keeps what it had and says why in `problem`. Nothing that was fetched is taken over while an event is being written, and a calendar whose events changed while it was being brought up to date is read again.

## Time zones and repeats

Events are parsed from iCalendar in the service. Times with a `TZID` use the IANA zone it names, also by its Windows name or behind a vendor's prefix. When the name means nothing, the file's own `VTIMEZONE` is followed, for repeats and edits too, and stays in the file as it was. Floating times and all-day events are local. Repeats follow `RRULE`, `RDATE`, `EXDATE` and overridden occurrences, and cancelled ones are left out. Alarms become `alerts`, the times to remind people, in milliseconds since 1970.

## In Roof

The shell requests events from 62 days ago through 400 days ahead. The notification center combines those events with calendars that extensions share, marks days that have events and lists the selected day’s events. An event’s `joinUrl` is the online meeting its service gives it, a link that is its whole location, or the first meeting link found in its location or description.

## Alerts

The service keeps the time up to which every alert has rung, the alerts nobody has shown yet and the snoozed ones in `~/.local/state/luft-calendar/alerts.json`, so nothing is lost while the computer is off or Roof restarts. It waits on a timer on the wall clock, which also goes off after sleep and when the clock is set, and looks again when events change.

An alert that's late still rings while its event isn't over. A reminder has nothing to be over, so it rings up to a week later. Of a series, only the latest one does. A snoozed alert is dropped when its event was deleted or moved, as its new time has an alert of its own.

Roof turns each alert into a notification, in the person's language, and then calls `AlertShown`.

## Saying when

Roof reads what people type, in `panels/calendar/phrase`, with the words and dates of Start's quick answers. Each reader takes a part of the sentence, such as a clock time or a repeat, and what none of them takes is the title. The title of a new event and Start's search use the same one.

## For extensions

With the `calendar` permission, an extension can list visible calendars, request events over a time range and listen for changes. It can also share a calendar with the notification center and other extensions. That calendar lasts until the extension withdraws it or stops. The [extension API](/build/extensions/api/#calendar) describes the methods and event fields.
