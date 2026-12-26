# luft-extents

Reads from Btrfs where each file's data lies: which stretches are compressed, how much they take on the disk, and which ones several files share. trustd copies homes with it, and the upgrade to encrypted homes asks it whether everything fits. It needs administrator rights.

```toml
luft-extents.workspace = true
```

```rust
let missing = Moving::measure(&homes, returning)?.missing(leaving);
```

- `Moving::measure` counts homes the way the import copies them, on a volume that is about to get back `returning` bytes. `missing` says how many bytes to free first when it also loses `leaving` bytes. `0` means they fit.
- `Space::of` counts one folder: what it stores, what has to stay until its copy is complete, and the largest file that can be emptied once it's copied.
- `Reader::inode` lists one file's extents, and `Shared::read` the extents used more than once on the whole file system.
