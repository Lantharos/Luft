# luft-calendar

Calendars and their events for Luft. [`services/calendar`](../../../services/calendar) is `luft-calendar`, the session service that keeps them; this crate holds the shared types and an async client for apps. How the calendar layer fits together is in [Calendars](https://docs.luft.computer/developers/system/calendars/).

```toml
luft-calendar.workspace = true
```

| Item | Use |
| --- | --- |
| `types` | Calendars, events and changes to them, as they travel over D-Bus |
| `client` | `calendars`, `change_calendar`, `subscribe`, `remove_calendar` and `refresh` over the session bus; `changes` streams the service's changes |
