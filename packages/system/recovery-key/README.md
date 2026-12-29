# luft-recovery-key

The recovery keys of people's encrypted homes and of encrypted drives, shared by trustd and Sushi. A key is twelve words from the BIP39 English list: 128 random bits and a 4-bit checksum. Read back, a key is the twelve words in lower case with single spaces between them, which is also an encrypted drive's passphrase.

```toml
luft-recovery-key.workspace = true
```

```rust
use luft_recovery_key::{Reading, read};

let key = luft_recovery_key::generate()?;
match read(b"lega winn thank year wave sausage worth useful legal winner thank yellow") {
    Reading::Key(passphrase) => {}  // the words spelled out
    Reading::Mistyped => {}         // twelve words whose checksum doesn't hold
    Reading::NotAKey => {}          // anything else, such as a passphrase
}
```

- Every word is unique in its first four letters, so `word` completes four or more letters, and takes a shorter word only when it's typed whole.
- The word list is in `src/english.txt`; see [CREDITS](CREDITS).
