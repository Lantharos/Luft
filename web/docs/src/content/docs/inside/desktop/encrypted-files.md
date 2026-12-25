---
title: Encrypted files
description: How Rover encrypts files with age and folders with gocryptfs, unlocks them with passwords, security keys and recovery keys, and keeps decrypted copies off the disk.
sidebar:
  order: 7.3
---

Rover encrypts files in the [age format](https://age-encryption.org) and folders as [gocryptfs](https://nuetzlich.net/gocryptfs/) vaults. The code is in `apps/system/rover/desktop/src/encryption`, and [Encrypting files and folders](/files/encrypting/) says how to use it.

## The lock

Every way that opens something is an age recipient stanza in the file's header, written by the `age` crate:

| Stanza | Arguments | Body |
| --- | --- | --- |
| `luft-password` | salt, scrypt work factor, sealed lock key, encapsulated key | wrapped file key, then the recipient |
| `luft-security-key` | credential ID, salt, whether a PIN is used, key name, sealed lock key, encapsulated key | wrapped file key, then the recipient |
| `mlkem768x25519` | encapsulated key | wrapped file key |
| `luft-recovery` | sealed lock key, lock MAC | the recovery recipient |

Each way derives a 32-byte seed, which is an age post-quantum identity (ML-KEM-768 with X25519):

- **Password**: scrypt with N = 2¹⁸, r = 8, p = 1, as strong as age's own password stanza, over the password and a 16-byte salt. Opening refuses work factors above 2²⁰.
- **Security key**: the key's FIDO2 hmac-secret output for a 32-byte salt, under the relying party `com.lantharos.files`, passed through HKDF-SHA-256. Credentials aren't resident, so the key holds nothing and works on any computer.
- **Recovery key**: a random identity, shown once as `AGE-SECRET-KEY-PQ-1…`. Its stanza is the native one, so `age -d -i key.txt` opens the file anywhere.

The file key is wrapped to each identity's public recipient with the native post-quantum stanza, and each Luft stanza carries that recipient, so Rover can lock a file again after an edit without any secret. Other age apps ignore the extra `luft-recovery` stanza.

Recipients are public, so anyone with a copy of one file could write a new header that opens with the same password and add a recipient of their own, hoping the person edits the file. Every lock therefore has a random 256-bit lock key. Each way seals it with ChaCha20-Poly1305 under HKDF-SHA-256 of its seed and a fresh salt, and the lock carries an HMAC-SHA-256, under the lock key, over every way's salt, work factor, credential, recipient and sealed lock key. Opening a file checks that MAC with the lock key its way unseals, and refuses the file when it doesn't match. Saving an edit uses the lock checked when the file opened, never the header as it is on disk then. Changing the lock keeps the lock key, seals it to new ways, and writes a new MAC. A forged header can still lock content to someone's password, as age allows anyone to encrypt to a recipient, but it can't make their edits go anywhere else.

The password and security key stanzas are Luft's own, so other age apps open these files only with the recovery key. That keeps several ways in one file, which age's `scrypt` stanza doesn't allow alongside others, and spares a separate plugin. [age-plugin-fido2-hmac](https://github.com/olastor/age-plugin-fido2-hmac) uses the same idea for keys, but its format is a draft without a stable release.

Headers show which kind of ways open a file, the security key's product name, and its credential and salt, which are the same in every file locked in one go. Files locked together can be told apart from others that way.

Files shared with **Share encrypted…** use only standard stanzas: `scrypt` for a password, or the person's own `age1pq…` or `age1…` recipient. Each person's own identity is in Luft Keyring's app secrets under `com.lantharos.rover`, `age-identity`.

## In Rover and on the desktop

A locked file's entry carries the name without `.age`, and its type comes from that name alone, never from its contents, so it shows the icon and kind of what it holds with a lock mark. A vault's entry drops `.vault`. Renaming adds the suffix back, sorting falls back to the full path so a plain file of the same name stays put beside it, and locked files get no thumbnail, preview or print. Kestrel's desktop icons do the same.

The recovery key's file dialog starts in Documents. When the place chosen is the folder of something it opens, inside a vault, or inside an unlocked one, the dialog warns that the key there protects nothing.

## Writing safely

Every change writes a new file beside the old one under a random name, opens it again and compares it byte for byte with what it should hold, and only then renames it into place:

- **Encrypting** checks the new file with the recovery identity, then removes the original.
- **Decrypting** compares the written file with a second decryption, then removes the encrypted one.
- **Saving an edit** and **changing the lock** also lock the new file to a one-off identity that checks it and is then forgotten. Its stanza stays in the header and opens nothing; the next change drops it.

Encrypting refuses links, files with more than one name, and folders that hold a mounted drive, a device, a socket or a pipe, since what can't be copied would be lost with the original.

Removing a plaintext file doesn't overwrite the blocks it used. On an SSD or Btrfs they can't be overwritten reliably anyway, which is why Luft's disk encryption matters underneath. Earlier versions also stay wherever they were copied before, such as a cloud drive's version history or a snapshot.

## Opening a file

`encryption_open` claims `$XDG_RUNTIME_DIR/rover-open/<random>.held`, locks the claim with `flock`, and decrypts the file into `$XDG_RUNTIME_DIR/rover-open/<random>/<name>`. The runtime folder is a tmpfs that only the person reaches, and the folders are made with mode 700 and a 128-bit random name. The claim records which file the copy came from and the lock checked when it opened. Rover then starts `rover --hold-file` in its own process group and hands it the locked claim as descriptor 3, so no path shows on its command line and the claim is never unlocked while the copy is in use. The holder:

- opens the copy in the app for its type. Sabine apps that are confined get it through the document portal.
- watches the folder with inotify. When the copy changes, it locks the file again with the recipients in its header, so it needs no password or key.
- every two seconds, checks whether a window title names the file, through `com.lantharos.Kestrel.OpenWindows`, or whether any of the person's processes has it, its document portal path, or the copy an app saved over by renaming, open.
- lets go when neither has been true for six seconds, when nothing showed the file within 90 seconds, when the screen locks (`org.freedesktop.ScreenSaver.ActiveChanged`), or on `SIGTERM` or `SIGHUP` when the session ends.

Letting go saves any last change, deletes the copy, takes it out of the document portal, removes its entries from `recently-used.xbel` and empties the in-memory thumbnails. When the file itself can't take the change, because it was moved, the folder became read-only or the drive is full, the change goes into `name (edited).ext.age` beside it. When neither works, the copy stays in memory until a later attempt succeeds or the session ends. A holder has no window, so it says each of these in a notification, as it does the first time a save fails while the file is still open. A holder that died leaves its claim unlocked, and the next holder locks a leftover copy that's newer than its file in the same way, then removes it.

What this can't promise:

- An app that holds the file in memory keeps showing it after the copy goes, and unsaved changes made after the screen locked are lost when it can't save.
- An app that shows the file without its name in the title and without keeping it open loses the copy after six seconds.
- Memory can be swapped out. Luft's swap files are on the encrypted disk, so a copy that reaches them is still encrypted at rest, but only by the disk's key.
- Another program running as the same person can read the copy while it exists. That person's own processes are outside what this protects against.

## Vaults

`Name.vault` holds `data`, the gocryptfs folder, and `unlock.age`, a random 256-bit gocryptfs password locked with the same stanzas as a file. gocryptfs reads the password on standard input, so nothing reaches the command line or a terminal. Its own `-fido2` option isn't used: it runs `fido2-assert`, asks for the PIN on a terminal, and allows only one way into a vault.

- **Encrypting a folder** initialises gocryptfs, copies the folder in on a scratch mount in the runtime folder, mounts it again to read every file back from disk, and compares it with the original before removing it.
- **Unlocking** mounts the vault at `Name`, beside it, and starts `rover --hold-vault`, which unmounts it with `fusermount3 -uz` when the screen locks or the session ends. **Lock when unused** passes `-idle` to gocryptfs. While it's unlocked, anything that reads that folder sees the plaintext, so a vault doesn't belong in a folder a sync or backup client copies.
- **Recovery**: `age -d -i key.txt Name.vault/unlock.age` gives the gocryptfs password, so stock gocryptfs opens a vault without Luft.

gocryptfs keeps file contents and names encrypted, but the vault shows how many files there are, roughly how large, and when they changed. Changing how a vault opens rewrites `unlock.age` only: the gocryptfs password and master key stay, so an old copy of `unlock.age` and a password it held still open the vault. Decrypting it and encrypting it again gives it new keys. It works as an ordinary FUSE mount for an unconfined session, which is how Luft's sessions run under SELinux.

## What stays private

- Thumbnails of files in a vault or the runtime folder go to `$XDG_RUNTIME_DIR/luft-thumbnails`, never `~/.cache/thumbnails`, and go when a vault locks or a copy is let go.
- Kestrel's search indexes only the home folder's own filesystem, so it skips vault mounts and the runtime folder.
- Rover never logs paths of decrypted copies or any key material. Passwords and seeds are wiped from memory with `zeroize` once used. The webview's own copies of what was typed can't be wiped.
- Rover, once it has handled a secret, and the holders turn off core dumps with `PR_SET_DUMPABLE`, so a crash writes nothing to disk.
- Thumbnails count as private by the device number of the file against gocryptfs mounts, so a path reached through a link still counts.

## Security keys

`luft-fido` (`packages/system/fido`) loads libfido2 and is shared with the sign-in service. Rover asks for hmac-secret with the PIN when the key has one, or with its own fingerprint check when it verifies by itself, and always the same way for a credential, since keys derive different secrets with and without user verification. Adding a key makes the credential and derives the secret: two touches.

## Testing

`cargo test -p rover encryption` covers the format: round trips, wrong passwords, tampering, the recovery key, saving edits and changing the lock. The headless Rover check, `kestrel/tools/session.sh capture --only apps:rover`, encrypts a file and a folder, opens them with a password, edits through a stand-in app, and checks the copy's cleanup and the vault locking with the screen.
