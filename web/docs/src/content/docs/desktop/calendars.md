---
title: Calendars
description: Bring in calendars from iCloud, Google, Nextcloud, any CalDAV server or a subscription, and see and plan your day beside the clock.
sidebar:
  order: 5.5
asks:
  - calendars
  - calendar accounts
  - google calendar
  - icloud calendar
  - caldav
  - { ask: add an event, to: adding-and-editing-events }
  - { ask: create event, to: adding-and-editing-events }
  - { ask: edit event, to: adding-and-editing-events }
  - { ask: move event to another calendar, to: adding-and-editing-events }
  - { ask: repeating event, to: repeating-events }
  - { ask: recurring event, to: repeating-events }
  - { ask: delete event, to: repeating-events }
  - { ask: subscribe to calendar, to: subscriptions }
  - { ask: ics, to: subscriptions }
  - { ask: webcal, to: subscriptions }
  - { ask: holidays calendar, to: subscriptions }
  - { ask: local calendar, to: calendars-on-this-computer }
  - { ask: new calendar, to: calendars-on-this-computer }
  - { ask: calendar without an account, to: calendars-on-this-computer }
  - { ask: hide a calendar, to: showing-and-coloring-calendars }
  - { ask: calendar color, to: showing-and-coloring-calendars }
  - { ask: event reminder, to: reminders }
  - { ask: set a reminder, to: reminders }
  - { ask: remind me, to: reminders }
  - { ask: snooze, to: reminders }
  - { ask: birthdays, to: saying-when }
  - { ask: join meeting, to: reminders }
---

Your events show in the [notification center](/desktop/notifications/#the-calendar), under the calendar: days with events have a dot, and picking a day lists what's on, today's to start with. Events stay there while you're offline.

## Calendars on this computer

You don't need an account. **Personal** is there from the start, and **New calendar…** under **Calendars** in Settings adds more, such as one for work and one for training. Their events stay on this computer and work offline, repeats and reminders included. To delete a calendar you added, open it in Settings and choose **Delete calendar**; its events go with it.

## Calendars from accounts

In Settings, under **Accounts**, choose **Add account**:

| Service | Gives |
| --- | --- |
| iCloud | Files, calendars or both |
| Google | Files, calendars or both, signed in through your browser |
| Nextcloud | Files, calendars or both |
| CalDAV | Calendars from any server that speaks CalDAV, such as Fastmail or your own, with its address, user name and password |

When an account offers both, choose what it's used for while adding it, or later by opening it in Settings. Turning off **Files** removes its folder in `~/Cloud`; your files stay in the cloud.

iCloud calendars need an app-specific password, which Apple keeps apart from your Apple Account password. Make one at account.apple.com, under Sign-In and Security, and enter it when you turn on calendars.

## Subscriptions

Holidays, sports fixtures and anything else published as a calendar address can be followed without an account. Choose **Subscribe to a calendar…** under **Calendars** in Settings, or **Calendar subscription** when adding an account, and paste an address that starts with `https://` or `webcal://`. Subscriptions are read-only and are checked again every hour.

## Adding and editing events

Add an event from the notification center, or open one there to change or delete it:

| Field | Holds |
| --- | --- |
| Title | What the event is called, and [when it is](#saying-when) if you like |
| All day | Whether it takes whole days instead of hours |
| Start and end | The day, and the time unless it's all day |
| Repeat | Never, or every day, week, month or year |
| Reminder | None, at the start, or 10 minutes, 1 hour or 1 day before. For an all-day event, at 9:00 that day, the day before or a week before |
| Calendar | Any calendar you can change whose events are shown |
| Location or meeting link | A place, or a link that gives the event a **Join** button |

### Saying when

Type a new event the way you'd say it, such as “lunch with Ana friday at 1”, and the day, time and repeat fill themselves in. What's left is the title. It works in the title field and in [Start’s search](/desktop/start/#search), where opening the result adds the event and shows it in the calendar.

| You can say | Such as |
| --- | --- |
| A day | tomorrow, next friday, 3 march, the 20th, in 2 weeks |
| A time | at 3pm, 14:30, noon, tomorrow evening, in 5 hours |
| How long | 3-5pm, for 2 hours, 3 august to 10 august |
| A repeat | every day, every other week, every monday and thursday, every last friday, every day until 20 june |
| A reminder | 2 hours before, 1 day before |

A birthday or an anniversary with a date comes back every year. Besides English, it understands Albanian, German, Croatian, Bosnian and Serbian.

Changes show right away and go to the calendar's account at the same time, so you need to be online unless the calendar is on this computer. When someone changed the event somewhere else in the meantime, Luft says so instead of replacing it, and their version is there when you open the event again.

Everything else an event has, such as its guests, description and other reminders, stays as it was. Changing or deleting an event with guests lets them know, the way your calendar's service does.

Pick another calendar to move an event there. Events with guests can only move within their account, and stay where they are on Google.

For an event someone else invited you to, you can set the reminder or delete it from your calendar; the rest is up to them. Subscriptions and calendars shared with you to look at can't be changed.

## Repeating events

When you save or delete an event that repeats, choose whether you mean only this event or all of them. Events you moved or deleted on their own stay that way when you change all of them. A new repeat is always for all of them.

The menu has the usual ones. For anything else, such as every second Tuesday, [say it in the title](#saying-when). An event that repeats in a way of its own keeps doing that unless you pick something else.

## Showing and coloring calendars

Every calendar is listed under **Calendars** in Settings. Its switch shows or hides its events. Open it to rename it, give it a color, unsubscribe, or delete one you added on this computer.

## Reminders

When an event has an alert, a notification comes at that time, with the event's time and place. Events with an online meeting, such as Google Meet, Zoom or Teams, get a **Join** button there and in the notification center.

To be reminded of something that isn't an event, type “remind me to call Mum in 5 hours” into Start's search or a new event's title. It goes in your calendar like any other event, ending when it starts, so it's on your other devices too when that calendar is. With a day but no time, it comes at 9:00.

A reminder's notification stays on screen until you've pointed at it, then waits in the notification center. Its buttons bring it back in 10 minutes or an hour. When the computer was off or asleep, you get what you missed once it's back: events that aren't over yet, and reminders from the past week.
