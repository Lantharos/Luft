# luft-accounts

The session service behind online accounts, their cloud drives and their calendars' sign-ins. Apps talk to it through the [luft-accounts crate](../../packages/system/accounts).

`luft-accounts` owns `com.lantharos.Accounts1` (see `packages/dbus/introspection/luft-accounts-service`) and starts when an app first asks for it. Adding the first account turns it on at sign-in, and removing the last one turns that off again; without accounts or a sign-in in progress it quits after a minute. Once an account needs it, it runs one `rclone rcd` and mounts every account with rclone's VFS cache, so files download when opened. Folders and files kept on the device live in `~/.local/share/luft-accounts/kept` and sync both ways with `rclone bisync`. Background syncing pauses on metered connections and below 20% battery, and drives reconnect after sleep and network changes.

| File in `data` | Goes to |
| --- | --- |
| `com.lantharos.Accounts1.service` | `/usr/share/dbus-1/services/` |
| `luft-accounts.service` | `/usr/lib/systemd/user/` |

It needs `fusermount3` and `/usr/libexec/luft-rclone`, the cloud drive helper in the `rclone` image part. The services development layer includes both the service and its helper. OneDrive, Dropbox and Google sign in with the app registrations in `data/apps.json`. Each account is used for files, calendars or both; [luft-calendar](../calendar) reaches calendars through `com.lantharos.Accounts1.Calendars`.

`cargo test` here covers token handling, filters, conflict names and error messages.
