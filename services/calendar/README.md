# luft-calendar

The session service that keeps Luft's calendars: one on this computer, those of online accounts over CalDAV and Microsoft Graph, and `.ics` subscriptions. Apps talk to it through the [luft-calendar crate](../../packages/system/calendar); [Calendars](https://docs.luft.computer/inside/system/calendars/) explains how it fits together.

`luft-calendar` owns `com.lantharos.Calendar1` (see `packages/dbus/introspection/luft-calendar-service`) and starts when Kestrel or Settings first asks for it. It gets account credentials from `luft-accounts` and caches everything in `~/.cache/luft-calendar`.

| File in `data` | Goes to |
| --- | --- |
| `com.lantharos.Calendar1.service` | `/usr/share/dbus-1/services/` |
| `luft-calendar.service` | `/usr/lib/systemd/user/` |
| `windows-zones.txt` | The program itself: the time zones Windows and Outlook have their own names for, from Unicode's CLDR |

`cargo test` here covers iCalendar parsing, repeats, time zones, edits and meeting links, and adds, changes, moves and deletes events against a small CalDAV server and Outlook of its own in `src/tests/servers`.
