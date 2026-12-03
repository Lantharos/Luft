# luft-signature

The signatures Luft and schelf.store make themselves: every one is an Ed25519 signature and an ML-DSA-65 signature over the same bytes, and a signature only holds when both do, so a forger has to break both. Both come from [AWS-LC](https://github.com/aws/aws-lc) through `aws-lc-rs`.

| | Bytes | Text |
| --- | --- | --- |
| Private key | Ed25519 seed (32), then ML-DSA-65 seed (32) | base64 |
| Public key | Ed25519 key (32), then ML-DSA-65 key (1952) | base64 |
| Signature | Ed25519 signature (64), then ML-DSA-65 signature (3309) | base64 |

```toml
luft-signature.workspace = true
```
