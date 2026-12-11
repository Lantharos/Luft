# luft-machines

Types and an async client for [`services/machines`](../../../services/machines), Luft's virtual machines service, plus the protocol its guest agent speaks.

```toml
luft-machines.workspace = true
```

| Item | Use |
| --- | --- |
| `types` | Machines, snapshots, new machines and changes, as they travel over D-Bus |
| `client` | `machines`, `create`, `start`, `sleep`, `snapshot`, `fork`, `run`, `copy_in`, `open_display`, `watch` and the rest, over the session bus; `signals` streams changes |
| `guest` | The frames `luft-guest` and the service exchange over vsock |
