---
title: Calendars
description: Bring in calendars from iCloud, Google, Outlook, Nextcloud, any CalDAV server or a subscription, and see your day beside the clock.
sidebar:
  order: 5.5
asks:
  - calendars
  - calendar accounts
  - google calendar
  - outlook calendar
  - icloud calendar
  - caldav
  - { ask: subscribe to calendar, to: subscriptions }
  - { ask: ics, to: subscriptions }
  - { ask: webcal, to: subscriptions }
  - { ask: holidays calendar, to: subscriptions }
  - { ask: hide a calendar, to: showing-and-coloring-calendars }
  - { ask: calendar color, to: showing-and-coloring-calendars }
  - { ask: event reminder, to: reminders }
  - { ask: join meeting, to: reminders }
---

Your events show in the [notification center](/desktop/notifications/#the-calendar), under the calendar: days with events have a dot, and picking a day lists what's on, today's to start with. Events stay there while you're offline.

## Adding calendars

In Settings, under **Accounts**, choose **Add account**:

| Service | Gives |
| --- | --- |
| iCloud | Files, calendars or both |
| Google | Files, calendars or both, signed in through your browser |
| OneDrive | Files, calendars or both, with a Microsoft account; its calendars are your Outlook calendars |
| Nextcloud | Files, calendars or both |
| CalDAV | Calendars from any server that speaks CalDAV, such as Fastmail or your own, with its address, user name and password |

When an account offers both, choose what it's used for while adding it, or later by opening it in Settings. Turning off **Files** removes its folder in `~/Cloud`; your files stay in the cloud.

iCloud calendars need an app-specific password, which Apple keeps apart from your Apple Account password. Make one at account.apple.com, under Sign-In and Security, and enter it when you turn on calendars.

## Subscriptions

Holidays, sports fixtures and anything else published as a calendar address can be followed without an account. Choose **Subscribe to a calendar** under **Calendars** in Settings, or **Calendar subscription** when adding an account, and paste an address that starts with `https://` or `webcal://`. Subscriptions are read-only and are checked again every hour.

## Showing and coloring calendars

Every calendar is listed under **Calendars** in Settings. Its switch shows or hides its events. Open it to rename it, give it a color, or unsubscribe.

## Reminders

When an event has an alert, a notification comes at that time, with the event's time and place. Events with an online meeting, such as Google Meet, Zoom or Teams, get a **Join** button there and in the notification center. Extensions can add calendars too: [Reminders](/personalize/reminders/) puts its dated reminders and birthdays beside your other events.
