---
title: Encrypting files and folders
description: Lock a file or folder with a password or a security key, open it, share it, and get back in with a recovery key.
sidebar:
  order: 3
asks:
  - encrypt a file
  - password protect a folder
  - encrypted folder
  - vault
  - age file
  - { ask: open encrypted file, to: opening-and-editing }
  - { ask: send encrypted file, to: sharing }
  - { ask: yubikey file encryption, to: security-keys }
  - { ask: forgot file password, to: the-recovery-key }
---

Rover encrypts files and folders right where they are. An encrypted file is unreadable to anyone who gets hold of it without the password or key: on a lost laptop, from another account on the computer, or in a cloud drive that keeps a copy.

## Encrypting

Right-click a file or folder in [Rover](/apps/rover/) and choose **Encrypt…**. Choose a password, add one or more security keys with **Add security key**, or both. Any one of them opens it.

- A file is encrypted in the open [age](https://age-encryption.org) format. On disk it's `name.ext.age`; Rover and the desktop show it by its own name and kind, with a lock on its icon.
- A folder becomes a vault, `Name.vault` on disk, which shows as one folder with a lock.

Renaming keeps it encrypted. A plain file with the same name can sit beside it, told apart by the lock.

The original goes only after the encrypted copy has been read back and checked.

## The recovery key

When Rover encrypts something, it shows a recovery key. Save it to a file, print it or copy it into a password manager, and keep it away from the computer. Saving starts in Documents, and Rover warns when the key lands next to what it opens. If every password and security key is lost, the recovery key still opens what you encrypted: choose **Recovery key** when Rover asks how to unlock.

The recovery key is a standard age identity, so any age app opens the files with it too.

## Opening and editing

Open an encrypted file as you'd open any other. Rover asks for the password, or for a touch of your security key and its PIN, and opens the file in the app that handles it.

- The app works on a decrypted copy kept in memory, never on the disk.
- When the app saves, Rover encrypts the file again. If it can't, because the drive is full or was taken out, a notification says so. Changes the file still can't take when you close it go into a new file next to it, named “(edited)”.
- The copy goes when the app's window closes, when the screen locks, or when you sign out. Save before you lock the screen.

Files someone shared with you open the same way, but changes to them aren't saved back. Use **Decrypt** to keep a normal copy.

## Vaults

Open a vault to unlock it. Its files then appear at the folder's own name, with an open lock on its icon, and every app sees them as a normal folder. It's also in Rover's sidebar for as long as it's open. Thumbnails of what's inside stay in memory.

While a vault is unlocked, apps that copy that folder, such as a sync or backup app, see its files unencrypted, so keep vaults out of folders they copy.

A vault locks again when the screen locks, when you sign out, or when you choose the lock beside it in the sidebar or **Lock** in its menu. To have it lock after a while without use, right-click it in the sidebar, choose **Encryption…** and set **Lock when unused**. Apps that still have a file from it open keep only that file until they close it.

## Changing how it opens

**More › Change password or key…** in the right-click menu changes or removes the password and adds or removes security keys. Saving asks you to unlock once more. The recovery key stays the same.

**Decrypt** turns a file or vault back into a normal file or folder.

## Security keys

Any FIDO2 security key that supports hmac-secret works, such as a YubiKey 5 or a Nitrokey 3. Adding a key asks for its PIN, or to choose one if it has none, and for two touches. A key with a fingerprint reader asks for your finger instead of a PIN.

The same key works on any computer with Luft. Too many wrong PINs lock the key itself, so keep another way in, a password or a second key, and the recovery key.

## Sharing

**More › Share encrypted…** in the right-click menu saves an encrypted copy for someone else, locked with either:

- **A password**: tell it to them some other way than the file. Anyone can open it with Luft or any age app.
- **Their key**: paste their age public key. Only they can open it.

To see your public key, right-click a file and choose **More › Share encrypted…**, then **Their key › Your encryption key**. You can also find it under **Encryption…** in the menu of an unlocked vault. Luft Keyring keeps its private half, so files shared with you open without a password while you're signed in.
