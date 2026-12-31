# luft-network

Network connections through NetworkManager, shared by Settings and Install Luft: Wi-Fi, wired, VPN and WireGuard, saved profiles, certificates, airplane mode, and whether each network is a home or a public one for the firewall.

```toml
luft-network.workspace = true
```

```rust
let network = luft_network::subscribe(observer, true).await?;
luft_network::airplane::set(true).await?;
```

`subscribe` returns a snapshot and keeps telling an `Observer` about changes and failed joins until `close`. `actions` joins, leaves and scans, `profile` edits saved connections, and `vpn`, `firewall` and `certificate` do what they're named for.
