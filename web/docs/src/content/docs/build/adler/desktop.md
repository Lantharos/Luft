---
title: Use the desktop
description: "File dialogs, notifications, saved settings, a tray icon, global shortcuts, passwords and printing for Adler apps."
---

Everything here works on Luft and on other Linux desktops, and starts the first time you use it. Rust calls it on `app`, which every command can take. What an interface asks for by itself is a function in `@lantharos/adler`.

## Choose files

The desktop's own dialogs open over your window. They give `null` when the person cancels.

```tsx
import { chooseFiles, chooseSavePath } from "@lantharos/adler";

const pictures = await chooseFiles({ filters: { Pictures: ["png", "jpg"] } });
const target = await chooseSavePath({ name: "Notes.txt", accept: "Export" });
```

There are also `chooseFile` and `chooseFolder`. In Rust they are methods, and cancelling is `None`:

```rust
#[command]
async fn export(app: App, notes: State<Notes>) -> adler::Result {
    let dialog = FileDialog::new().name("Notes.txt").filter("Text", ["txt"]);
    if let Some(file) = app.choose_save_path(dialog).await? {
        std::fs::write(file, notes.as_text())?;
    }
    Ok(())
}
```

## Keep settings

A `Saved` value is still there when the app opens again. It is a file in the app's folder, starts as its `Default`, and the interface follows it like a topic.

```rust
/// How the list looks.
static LOOK: Saved<Look> = Saved::new("look");

#[adler::data]
#[derive(Clone, Default)]
struct Look {
    oldest_first: bool,
}

#[command]
fn turn_around(app: App) {
    app.change(&LOOK, |look| look.oldest_first = !look.oldest_first);
}
```

List it with `.topics(adler::topics![LOOK])`, and `look()` in the interface always has the newest value. Rust reads it with `app.saved(&LOOK)`. You can add and remove fields later: new ones start with their default.

## Notify

```tsx
import { notification } from "@lantharos/adler";

notification({
  title: "The tea is ready",
  buttons: [{ label: "One more minute", onClick: () => start(1) }],
});
```

Clicking a notification brings your window forward. Give it an `id` to replace it with a newer one or take it back with `closeNotification`, and a `reply` to let people answer in it. The same in Rust, for an app that may have no window open:

```rust
app.notify(
    Notification::new("The tea is ready").button("One more minute", |app| brew(app, 1)),
);
```

## Live in the tray

```rust
fn show_tray(app: &App, muted: bool) {
    app.show_tray(Tray::new().tooltip("Soundboard").menu([
        TrayItem::check("Mute", muted, show_tray),
        TrayItem::separator(),
        TrayItem::new("Quit", App::quit),
    ]));
}
```

Call it again whenever something in it changes. Clicking the icon brings the window forward, unless you give the tray an `on_click`. The icon is your app's own, and `icon` or `icon_name` picks another.

To keep the app running when its window closes, hide the window instead:

```tsx
import { hide, onCloseRequest } from "@lantharos/adler";

onCloseRequest(hide);
```

A hidden window draws nothing and gives back its graphics memory. `present` shows it again, and so does opening the app a second time. GNOME shows no tray icons without an extension, so don't make the icon the only way back.

## Start at sign-in

```rust
let starts = app.start_at_sign_in(true).await?;
```

The answer is whether the app starts from now on, as the person can refuse a sandboxed app. `app.starts_at_sign_in()` tells how it is now. To start without a window, name an argument in `App.toml` and look for it in setup:

```toml
[app]
autostart_arguments = "--background"
```

```rust
if app.launch().arguments.iter().any(|argument| argument == "--background") {
    app.hide();
}
```

## Global shortcuts

Keys that reach the app whichever window is in front:

```rust
app.bind_shortcuts([
    Shortcut::new("mute", "Mute the microphone")
        .keys("Ctrl+Shift+M")
        .on_press(mute)
        .on_keys(|app, keys| app.send(&MUTE_KEYS, &keys.map(str::to_owned))),
])
.await?;
```

The desktop asks the person the first time, and they can choose other keys. `on_keys` hears which ones they are, in words you can show. `on_release` is there for push to talk.

## Passwords

```rust
app.secrets().set("token", &token).await?;
let token = app.secrets().get("token").await?;
app.secrets().remove("token").await?;
```

They are in the person's keyring, and each app only sees its own.

## Print

```tsx
import { print } from "@lantharos/adler";

const printed = await print({ pdf: "/home/ada/Invoice.pdf" });
await print({ pictures: ["/home/ada/Lake.jpg"], title: "Lake" });
```

Pictures get a page each. In Rust it's `app.print(Print::pdf(file)).await?`.

## Sleep, idle and power

```rust
let awake = app.keep_awake("Copying your photos").await?;
let watch = app.on_idle(Duration::from_secs(300), |app, idle| pause(app, idle)).await?;
app.on_power(|app, event| match event {
    PowerEvent::Suspending => save(app),
    PowerEvent::Source(source) => app.send(&ON_BATTERY, &source.on_battery),
    _ => (),
})
.await?;
```

`awake` and `watch` count for as long as you keep them, and end when they're dropped. `keep_screen_on` also keeps the screen from turning off.

## Recent files

Files people choose in a dialog are in the desktop's recent ones already. Add others, such as ones you opened from a list of your own, with `app.add_recent(&file).await?`.

## In a sandbox

On Luft, apps from Schelf run in a [sandbox](/build/sandbox/app-sandbox/). Only `app.on_power` needs an entry in `[sandbox]`, and a file or folder the person chooses in a dialog is open to your app wherever it is. Three things differ:

| | In a sandbox |
| --- | --- |
| `app.starts_at_sign_in()` | Says what the desktop last answered, and can't see when the person turns it off in Settings |
| `app.on_power` | Gives an error unless `App.toml` has `power = true` under `[sandbox]`, which people see before they install your app and can turn off |
| `app.add_recent` | Keeps the list inside the sandbox |
