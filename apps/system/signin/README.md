# Network Sign-In

Network Sign-In opens the page a Wi-Fi network shows before it lets you online, as in hotels, airports and trains. Roof starts it from a notification when NetworkManager finds such a network.

It has no interface of its own. The page opens in a window of the Helium in Luft's image, in [Schelf's sandbox](../schelf/sandbox) with nothing but the network, and `data/windows` keeps the page's other windows free of tabs. The window closes once NetworkManager says you're online, and everything the page stored is deleted.

## Build and run

```sh
cargo run -p signin
```

It only opens while NetworkManager's `Connectivity` isn't full, so try it on a network that asks you to sign in.
