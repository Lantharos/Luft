# luft-fingerprint

Fingerprint readers through fprintd, shared by Settings and Install Luft: whether there is a reader, which fingers are added, adding and removing them.

```toml
luft-fingerprint.workspace = true
```

```rust
let prints = luft_fingerprint::list().await?;
```

`enroll` starts adding a finger and reports each scan's result until it's done, and `stop` cancels it.
