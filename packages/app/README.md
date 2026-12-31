# luft-app

What Luft's apps share on their native side: Kestrel's palette, the desktop's fonts, launching other apps, thumbnails, D-Bus connections and the desktop portals. The `sabine` feature adds what [Sabine](https://github.com/Lantharos/Sabine) apps start from: a frameless glass window with a blurred sidebar, single-instance activation and typed bridge commands.

## Setup

Add it to an app's `desktop/Cargo.toml`, with the features the app needs; the root `Cargo.toml` says where it lives:

```toml
luft-app = { workspace = true, features = ["sabine", "apps", "thumbnails"] }
```

Opening the window, bridge commands, the exports and the optional features are in [Writing a Luft app](https://docs.luft.computer/build/writing-apps/).
