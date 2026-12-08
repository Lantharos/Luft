# luft-organization

An organization's signed enrollment and release files, and a computer's membership: joining pins the key that signed the enrollment file, and later files count only when that key signed them and they're newer. How it works is in [How policy is enforced](https://docs.luft.computer/inside/organizations/policy/#joining-an-organization), how organizations use it in [Joining computers to your organization](https://docs.luft.computer/organizations/joining/).

```rust
use luft_organization::{Enrollment, Membership};

Membership::system().join(Enrollment::read(&text)?)?;
```

The `fetch` feature downloads an organization's newest file from its address. `cargo test` covers signing and refusing changed or foreign files, codes, keeping secrets to root, taking only newer policy and leaving with a release.
