# luft-security-keys

Finding and adding security keys through `luft-sign-in`, shared by Settings and Install Luft.

```toml
luft-security-keys.workspace = true
```

```rust
let key = luft_security_keys::find().await?;
```

`enroll` says when the key needs a touch. It takes the call that asks for the key to be enrolled: Settings calls `AddSecurityKey` itself, Install Luft asks its installer service. `outcome` turns a reply from the sign-in service into a `SignInChange`, with its refusals told apart.
