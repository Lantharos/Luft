# luft-tls

TLS for every Luft program that makes its own connections: rustls on aws-lc-rs, offering `X25519MLKEM768` first. Luft's own servers get only hybrid post-quantum groups. [Encrypted connections](https://docs.luft.computer/inside/security/network/#encrypted-connections) says why.

```toml
luft-tls = { workspace = true, features = ["ureq"] }
```

| Item | Use |
| --- | --- |
| `Peer::of(url)` | Whether a URL is one of Luft's servers |
| `provider(peer)` | The rustls crypto provider for that peer |
| `install()` | Makes the provider for other servers the process default, for libraries that pick their own TLS settings |
| `ureq(peer)` | A ureq TLS config with the provider and the system's certificate authorities |
| `Agents` | One ureq agent for Luft's servers and one for the rest, picked by URL |

`cargo test -p luft-tls` runs handshakes in memory against servers with and without hybrid groups.
