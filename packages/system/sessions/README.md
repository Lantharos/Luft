# luft-sessions

The desktops installed in `wayland-sessions`, read the same way by the login screen in Roof and the greeter service.

```rust
let sessions = luft_sessions::discover();
let session = luft_sessions::preferred(&sessions, &default_session);
```

`preferred` picks the session named, otherwise Luft's own, otherwise the first one installed. `Session::command` and `Session::environment` are what starts it.
