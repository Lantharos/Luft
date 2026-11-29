# luft-security-keys

Finding and adding security keys through `luft-sign-in`, shared by Settings and Install Luft.

```toml
luft-security-keys.workspace = true
```

```rust
let window = luft_security_keys::register(window, &events, add);
```

`register` adds `security_key_find` and `security_key_add`, which sends `security-key.touch` before each touch the key needs. `add` is what asks for the key to be enrolled: Settings calls `AddSecurityKey` itself, Install Luft asks its installer service. `outcome` turns a reply from the sign-in service into a `SignInChange`, with its refusals told apart.
