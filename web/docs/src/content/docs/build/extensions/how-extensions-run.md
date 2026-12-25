---
title: How extensions run
description: Where Luft runs an extension, what holds it there, and the guards every extension gets.
sidebar:
  order: 5
---

An extension is a JavaScript module written against the versioned API object Roof hands it, never against Roof's own code. Where it runs decides what holds it. An extension inside Roof runs in Roof's `roof-extensions` program, in one JavaScript realm with every other extension there, so it can draw in the desktop itself, and nothing walls it off. An extension in a sandbox reaches only what the API serves it across a process boundary. Luft runs an extension inside Roof only when someone vouched for it.

There are three ways an extension runs:

- **Inside Roof, from schelf.store**, when the store approved that exact release to run there.
- **In a sandbox**, which is how every other extension runs: a release from schelf.store that isn't approved to run inside Roof, and anything in the account's own folder.
- **Inside Roof without a review**, when the person approved an extension from their own folder while [Developer tools](/system/security/#developer-tools) is on.

What Luft does for everyone, such as the emoji picker, clipboard history and dictation, stays built into Roof. Extensions are for what's optional.

## Where an extension runs

Roof decides by the folder an extension is in, never by anything the extension says about itself. Each folder inside these is one extension, named after the manifest's `id`:

| Folder | Holds | Runs |
| --- | --- | --- |
| `/var/lib/luft/extensions/<uid>` | Releases schelf.store approved to run inside Roof, for that account | Inside Roof |
| `/var/lib/luft/sandboxed-extensions/<uid>` | Other releases from schelf.store, for that account | In a sandbox |
| `/var/lib/luft/unreviewed-extensions/<uid>` | Copies the person approved, and the record of folders they approved | Inside Roof while Developer tools is on, otherwise in a sandbox |
| `~/.local/share/luft/extensions` | Anything else, such as an extension someone unpacked or is writing | In a sandbox |

The first three count only when the folder and every folder above it belong to root and nobody else can write to them. Otherwise Roof treats what's there like an extension from the account's own folder. Only the system packages service, `com.lantharos.Packages1`, writes there. Before it unpacks a store release, it checks that schelf.store's root key vouches for the key that signed the listing, that both the listing's signatures hold, Ed25519 and ML-DSA-65, that the listing hasn't expired, and that the archive is a release the listing names. Only a release the listing marks approved to run inside Luft, from a publisher it marks verified, goes into the first folder; any other goes into the second, which Roof never runs inside itself. Either way it unpacks with no links leading out and nothing anyone else can write, so nothing the person runs can change what the sandbox runs, and the release keeps getting the store's updates.

An extension is in only one of the store's folders. An update the store approved to run inside Roof moves it from the second folder into the first. Schelf never makes that move by itself: the update waits under Updates until the person agrees to the extension running inside Luft, and until then it keeps its sandboxed release. The same holds when the store approves the very release already installed in its sandbox: Schelf offers it as an update, downloads it again, and the service checks it as it would any other before moving it. Once it runs inside Roof, later approved updates are routine again. A release that isn't approved never replaces another version that is: the service refuses it, and Schelf doesn't offer it as an update, so an extension running inside Roof keeps its approved release until a newer one is approved too. When the store takes back its approval of the release installed, Schelf's next update check puts that same release into the second folder without asking, and Roof moves it into its sandbox right away, or leaves it off when it needs a part of the API a sandbox can't have.

A copy in the account's own folder of an extension a store folder already has is ignored. Settings, stored values and data are keyed by id, so the copy that runs keeps them. `List` on the [D-Bus interface](/build/extensions/distributing/#the-d-bus-interface) gives each extension's `origin`, `store`, `store-sandboxed`, `copy`, `folder` or `own`, and the copies it ignored.

## Extensions nobody reviewed

With [Developer tools](/system/security/#developer-tools) on, a person can run an extension from their own folder inside Roof: one they trust that isn't on schelf.store, or one they are writing that needs a part of the API a [sandbox leaves out](/build/extensions/manifest/#in-a-sandbox). Settings offers two ways on the extension's page, each after a modal that says what it means and an administrator's password, every time:

- **Install a copy** hands the system packages service the extension's folder as an open file descriptor. The service reads beneath that descriptor alone, refusing links, other mounts, anything that isn't a file or a folder and anything that doesn't belong to the caller, and puts a copy owned by root in the account's folder of unreviewed copies. What runs can't change afterwards. Updating means installing a copy again.
- **Run from its folder** records the exact folder in a file owned by root, and Roof runs the extension from there, so an edit runs on reload. Anything that can write that folder can then run code inside Roof, which the modal says.

The service refuses both while Developer tools is off and to every program but Settings from the system image. It reads the switch from `com.lantharos.Greeter1` itself, and so does Roof, never from the home folder, settings or its environment. Turning the switch off puts every unreviewed extension back in its sandbox at once, whatever was approved. Taking an approval away needs no password. Settings marks these extensions **Not reviewed** wherever it lists them.

## What permissions are

The permission list in the manifest decides what the API object has. An extension that didn't ask for `taskbar` gets no `taskbar`, `network.fetch` refuses hosts the manifest doesn't name, and so on. The list is also what Schelf and Settings show people, and what schelf.store reads from the release and sends to review when it grows.

Trusted extensions run in the Roof extension service. Permissions describe the API they use. Their helpers run with the account's access to files and the network. That is why only vouched-for code gets there: schelf.store's review and approval of the extension and of any release that asks for more, the signed index Schelf and the packages service check before installing, the consent people give before installing and again when an update asks for more or moves an extension out of its sandbox, and Schelf turning a pulled release off on every computer that has it. For an unreviewed extension, the person's own approval takes the store's place.

In a sandbox, the list is the wall: the process can reach nothing but the parts of the API it was handed. The [manifest reference](/build/extensions/manifest/#in-a-sandbox) lists the parts a sandbox leaves out, and Roof serves the same list as `SandboxLeavesOut`, which Schelf reads. A sandboxed extension that asks for one of them isn't started, and `List` gives its state as `store-only`. Schelf doesn't install a store release like that until the store approves it to run inside Roof.

## The sandbox

Roof starts a separate V8 host for each enabled sandboxed extension. The host loads the extension's module and gives it a proxy for the version 1 API. Turning the extension off stops its host.

The host runs under bubblewrap with every namespace of its own and no further user namespaces, so it has no network but its own loopback, sees no other process and reaches no socket outside. It sees `/usr` read-only, its own folder read-only and its data folder writable, a fresh `/tmp`, and nothing of the home folder, `/run` or `/etc`: no session bus, display, sound server or keyring. Its environment is cleared. Every process in it runs under a system call filter that refuses other processes' memory, mounts and namespaces, the kernel's keyrings, modules and logs, BPF, `io_uring`, `userfaultfd`, `perf_event_open` and faking terminal input. Memory is capped at 512 MB, and under the systemd user manager the host also gets a scope in `app.slice` with 768 MB, no swap, 64 tasks and a low CPU weight. Running out of that memory ends only the process the kernel picks, so the host's own exit says what happened. The extension's code only runs once that scope exists. A helper the manifest names runs in the same sandbox.

Roof and the host talk over the host's standard input and output, one JSON message a line, never over the session bus. Roof treats every message as hostile. Lines are capped at 2 MB. A host gets a burst of 400 messages and 8 MB, then 200 messages and 2 MB a second. Every argument is rebuilt from the shape its call takes, with lengths, numbers and nesting held to ranges, and only the calls Roof serves exist. A host holds at most 512 lasting things, such as tiles and pop-ups. Nothing in Roof ever waits on a host: callbacks run while Roof goes on, and an answer later than 10 seconds, a host that sends more than it may, a message Roof can't read or a host that exits turns the extension off, with the reason on its page in Settings. A host stopped from outside its sandbox, as the user manager does to every scope when the computer shuts down or restarts, just stops: it stays on and starts again with the next session. What the API reads without asking, such as the appearance, settings and stored values, is mirrored in the host, so reading it costs nothing.

Whatever the folder, every extension is also held to the [guards](/build/extensions/guards/) Roof puts on each call.
