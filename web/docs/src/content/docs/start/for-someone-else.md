---
title: Setting up a computer for someone else
description: Install Luft on a computer that's for someone else, so it greets its owner the first time they start it.
sidebar:
  order: 6.5
asks:
  - install for someone else
  - { ask: prepare a computer as a gift, to: installing-it }
  - { ask: install luft for a customer, to: installing-it }
  - { ask: preinstall luft, to: installing-it }
  - { ask: first start of a new computer, to: when-its-owner-starts-it }
  - { ask: copy one install onto many computers, to: the-same-install-on-many-computers }
---

A computer for a friend, a customer or a colleague doesn't need your account on it. Install Luft says who the computer is for, and when it's for someone else, it installs Luft without an account and leaves language, account and password to whoever starts it first.

## Installing it

Start from [the USB stick](/start/usb-stick/) as usual. After the note that Luft isn't finished yet, Install Luft asks **Who's this computer for?** Choose **Someone else**.

1. **Where Luft goes.** A whole drive, next to Windows, or free space. Replacing another Linux isn't offered, since that keeps someone's files and account.
2. **Wi-Fi**, if you like. The network isn't kept: the owner joins their own.
3. **Restart.** With Secure Boot on, Install Luft shows the code for [the blue screen](/start/first-start/#the-blue-screen) that comes after the restart. Type it there, so the owner never sees that screen.
4. **Ready for its owner.** Luft starts once more and says the computer is ready. Choose **Shut down**.

There's nothing to choose about encryption. The part of the drive for people's homes stays empty until its owner takes over, and is encrypted for them then.

## When its owner starts it

The first start welcomes the owner, and says which organization the computer belongs to when you [joined one](/organizations/joining/) while installing. Then it asks what Install Luft would have asked you:

1. Language, keyboard and time zone.
2. Wi-Fi, if they like.
3. Their name, a user name and a password, with a recovery key if they like. The password encrypts their files.
4. The computer restarts, and they sign in with that password.
5. A fingerprint or a security key, when the computer has a fingerprint reader or a key is plugged in.

Until they've finished, every start begins from Luft as it was installed, so nothing anyone tried before stays on the computer. The keys to their files are made when they choose their password, and whoever installed Luft never had them.

## The same install on many computers

A drive installed for someone else can be copied onto identical computers. You can copy it any time before its owner has set it up. Each computer makes its own machine ID, SSH host keys and encryption keys.

With Secure Boot on, each computer has to trust Luft's key itself, since that's kept in the computer and not on the drive. A computer that doesn't yet says *Verification failed: (0x1A) Security Violation*: choose **Enroll key from disk** as in [The firmware forgot its settings](/system/recovery/#the-firmware-forgot-its-settings).

Before selling a computer or giving it away, [erase it](/system/erase/) and it starts like this again.
