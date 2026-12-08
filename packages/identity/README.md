# luft-identity

Who calls Luft's services, and what each app was allowed. Every service and app that decides something about its caller uses this crate, so they all follow the rules in [Who an app is](https://docs.luft.computer/inside/security/identity/). Apps get it through `luft_app::identity`.

```toml
luft-identity.workspace = true
```

| Item | Use |
| --- | --- |
| `caller::of_sender`, `caller::of_process` | Who sent a message or runs a process: you, a sandboxed app by its app ID, or an unknown sandbox, counting apps with full access as you |
| `caller::sandboxed` | The same from the sandbox alone, before full access |
| `caller::refuse_sandboxed`, `caller::uid` | Turning away anything but you, and the caller's account |
| `caller::luft_program`, `program::of_process` | Which of Luft's own programs from the system image sent a message or runs a process, for the few calls only one of them may make; see [Luft's own programs](https://docs.luft.computer/inside/security/identity/#lufts-own-programs) |
| `program::is_installed_file` | Whether a process's program file, opened through its `exe`, is the image's program at a path, for checks that go by the program alone |
| `caller::session_unit` | The unit of the desktop a message came from, such as `kestrel.service`, for system services that only Kestrel or one of its services may call |
| `sandbox-cases.ini` | How processes are judged, case by case, checked against this crate and Kestrel's compositor alike |
| `permissions` | The desktop portal's permission store: `lookup`, `answer`, `allowed`, `values`, `set`, `set_values`, `forget`, `remove`, `entries` and `changes`, with the tables Luft keeps there |
