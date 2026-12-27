---
title: How system packages work
description: How packages from Fedora and added software sources become a system extension built for each version of Luft, without changing the sealed image, and which changes need an administrator.
sidebar:
  order: 10
---

The packages someone asks for, command-line tools from Fedora among them, become one [systemd system extension](https://www.freedesktop.org/software/systemd/man/latest/systemd-sysext.html), which systemd lays over `/usr` and `/opt` at the first sign-in. Each version of Luft on the computer gets its own build, made against exactly that version, so an update or going back never meets packages built for something else. Builds share the files they have in common, as the versions of Luft do. Using them is covered in [System packages](/system/system-packages/); the service is `packager` in `services/packages`.

## Who does what

Building runs packages' scriptlets and talks to the network, so it's kept apart from what changes the running system.

- `packager.service` (`com.lantharos.Packages1`, started on demand) builds, and keeps the list, package files and software sources under `/var/lib/luft/system-packages`. It sees the system read-only, can write only its state and cache folders, has no devices, and holds only the capabilities building needs.
- `luft-system-packages-activate@.service`, one instance per request on a socket only root can open, brings a finished build into the running system or takes the packages away. It reads nothing from the build service but the word asking for one of the two.

Everything lives in `/var`, on the encrypted machine volume, so going back to an earlier version keeps the list and the sources. A drop-in for dnf adds the sources folder to its `reposdir`, so `dnf repolist` on the computer sees them too.

## Building

`packager` builds in a private mount namespace, so nothing it mounts outlives the build.

1. Mount the version's system read-only from the composefs repository, checked file by file against its digest as the startup image does, with a writable overlay on top. A change that only adds packages to the running system goes on from its last build instead ([below](#going-on-from-the-last-build)).
2. Resolve with `dnf --installroot` against that version's own package database, using only Fedora's repositories, [Luft's QEMU](#lufts-qemu) and the added sources, with weak dependencies as on any Fedora. Only what the transaction adds brings its recommendations, so Luft's own set stays as small as it was built.
3. Leave out what can't be a system package ([below](#whats-refused)), so one package doesn't keep the others from being built. A requested package that's refused, or that dnf finds nothing called, is left out by itself; a refused dependency is excluded with `excludepkgs` and resolved again with `--skip-broken`, which leaves out what needs it. What's left out, and why, is in the build's `left_out` and Schelf's list, and packages a change asks for fail it instead. A conflict with Luft's own files, found after installing, builds again without the package that has it.
4. Check every package against the keys of where it came from and no others: Fedora's against Fedora's keys, Luft's against Luft's, each source's against the keys it was added with. One source's key can't vouch for a package from Fedora or from another source. Package files installed by themselves are checked against their digests, as `dnf install ./file.rpm` does.
5. Install with `rpm` inside a bubblewrap sandbox whose whole file system is the build root: no network, its own namespaces, a fresh `/tmp` and `/run`, only harmless devices, no `/proc` or `/sys`, and only the capabilities that write files, with the bounding set narrowed so a file capability a scriptlet sets can't hand more back.
6. List what the extension holds: only the files the packages own, plus what scriptlets made in `/usr` and `/opt` that's new to the system, such as the `/usr/bin` links Electron apps make to their programs in `/opt`. Paths go through the build root's own links first, so a file in `/usr/sbin` or `/lib` ends up in `/usr/bin` or `/usr/lib`, and the extension never has a folder where Luft has a link. A file that would differ from one in the system is refused, and one that's identical is left out, so the extension never hides part of Luft. `/usr/local` is a link to `/var/usrlocal`, which belongs to the administrator: a package with files there is refused, since a folder in the extension would hide the link, and scriptlets find its folders made as at startup, but what they put there stays in the build root. The list is kept in memory, with each path's owner, mode, time and attributes as the build root has them, and nothing is copied for it. Folders the system has already stay as they are there, since the topmost layer decides a merged folder's owner and mode.
7. Point links that `alternatives` made through `/etc/alternatives`, such as binutils' `/usr/bin/ld`, straight at the program chosen in the build root, since `/etc` isn't part of the extension.
8. List files under `/etc` and `/var` below `/usr/share/factory` in the extension, with their owner and mode noted. Repository files and keys a package brings are left out: sources are only added with a confirmation. Pipes and sockets are left out too, since programs make those for themselves.
9. Declare the users and groups the packages made in a sysusers.d file that comes first, with the IDs they have on the computer.
10. Turn services on with `systemctl preset`. Fedora's presets decide for the packages they mention; services of requested packages they don't mention are turned on, and those of dependencies they don't mention stay off until something starts them. `SetService` turns one off or on again: `services-off.json` beside the list names those that are off, the activation service stops or starts the unit, and activating a build leaves them out. A package that leaves the list takes its choices along.
11. Look up every path's SELinux label with `matchpathcon` in the build root's file contexts. They can name types the running version's policy doesn't have, since the policy of the version it's built for does. A path they give no label gets its folder's.
12. Store what's in the files. Each content is kept once in `/var/lib/luft/system-packages/objects`, named by its SHA-256 and shared by every build that has it. What isn't there yet is cloned from the overlay's layers, which are on the same volume, so nothing is copied. A package's header names the digests of its files, and a file that still has the size and time from the header isn't read when its content is stored already. Everything else is read, so content is only ever stored under its own digest.
13. Make the build's image with `mkcomposefs`: an EROFS file with every path's owner, mode, time, label and attributes, and which object holds its content. Contents of up to 64 bytes are in the image itself. For 5,000 files it's about 1.5 MB. It gets its final name only once all of it and every object it names is on the drive.

A build stops before it downloads or installs anything when that would use the space that open homes leave free for the system, 4 GB or a sixteenth of the volume if that's less, because a home can't be saved to once the volume is full.

Removing packages makes room, so it may use half of that space on the way, and taking the last ones away needs none. When installing everything at once wouldn't fit, the build first gives up the [kept build root](#going-on-from-the-last-build) it can't go on from. Then it installs the packages in the order rpm would, an eighth of that space at a time, and after each part has the files use the blocks of the stored objects with the same content. Only the package database, what isn't stored yet and one part at a time take up space, so a removal needs a few hundred megabytes however much stays installed.

dnf downloads up to 20 packages at once. The packages of every build on the computer stay in dnf's cache, under `/var/cache/luft/system-packages`, so building again, for another version or after a removal, downloads only what's new. `luft-system-packages-metadata.timer` brings the repositories' metadata up to date every four hours while there are system packages and the connection isn't metered, so a change rarely waits for it. It also frees what no build needs any more ([below](#freeing-space)). dnf still refreshes it whenever it's older than the repository allows.

When someone opens a package's page in Schelf, or `schelf install` asks to confirm, `Prepare` resolves and downloads what installing it would, without asking anyone for a password, so the install finds everything in the cache. It needs `com.lantharos.packages.tools`, does nothing over a metered connection or while the packages are being changed, and what nobody went on to install leaves the cache when the service stops.

### Luft's QEMU

The image has a few packages of a patched QEMU for [Machines](/inside/system/machines/), and Fedora's QEMU packages only go with each other at exactly the same release. So everything that needs more of QEMU, such as libvirt, takes the rest of the same build. Each build is published once under `get.luft.computer/packages/qemu`, in a folder named after its metadata's checksum, and the image's `/usr/share/dnf5/repos.d/luft-qemu.repo` names the one it was made with. That repository comes before Fedora's, and its packages are signed with a key that's made for that one build, never stored, and whose public half is in the image as `RPM-GPG-KEY-luft-qemu`. An image built on your own computer names a folder that isn't published, so there dnf goes on without it.

### Going on from the last build

The running system's build root, what installing its packages changed over the system, is kept in `/var/cache/luft/system-packages/kept`. A change for the same version that only adds packages mounts it as a layer under a new writable one and installs only the new packages into it, checked as in step 4: dnf resolves against the packages already there, and the list, the checks for administrators and the build cover the whole set, as they would building from nothing. Each such change adds a layer. Once a change is done, the kept files use the blocks of the stored objects with the same content, so little of the root but its package database takes up space of its own.

Files of users and groups the packages made get the IDs these have on the computer before the root is kept, with their special modes and file capabilities. Going on from it, those accounts are there already, and the sysusers.d file has them together with what the new packages add.

The build starts from the system alone when anything it can't tell for sure might differ: the build in place isn't the one the root made, the version or the sources changed, packages are removed, the transaction would upgrade, replace or remove one that's there, an update runs, a user or group the packages made is missing on the computer or has another ID there, or the last build made the eighth layer, which isn't kept. A removal is always built from nothing because files scriptlets make belong to no package, and only a fresh root shows which ones the remaining packages make.

Extensions are merged without `nosuid`, so setuid and setgid helpers such as Chromium's sandbox or 1Password's work.

## dnf on the computer

`/usr/bin/dnf` and `/usr/bin/yum` are the `schelf` command, which answers as dnf when it's run by that name: what would change the system goes to Schelf, and `dnf5` runs everything else: queries, `download`, `makecache` and any command with `--installroot`. In a container, where systemd isn't running, it's plain dnf, so images built on Luft's install packages as usual. Interactive shells route `dnf5`, `apt`, `apt-get`, `pacman` and `zypper` to it too, and `sudo` in front of them runs it without `sudo`.

`dnf install`, `remove` and `search` only look in Fedora and your software sources, and the packages named in one command go in together. Package files and their addresses go to `schelf install`. `apt`, `pacman` and `zypper` are links to it in `/usr/libexec/schelf`, and let Schelf choose where each name comes from, as `schelf install` does. Run as root through `sudo` or `pkexec`, it runs again as the account that asked, with that account's session, since Schelf works in an account and polkit decides on that session. Luft's own callers, the build and Schelf's catalog, call `dnf5` directly.

## Who needs a password

`Install` and `Remove` need `com.lantharos.packages.tools`, which the active session at the computer has without a password, and `com.lantharos.packages.change`, `auth_admin_keep`, once the service finds the change isn't plain. `InstallFile` and `SetService` always need the latter, and adding or removing a source `com.lantharos.packages.sources`. Schelf's view of a package decides nothing: the service looks at what it resolved, twice, before anything is merged.

1. After resolving and before any scriptlet runs, from the packages' headers. Every package the change brings in, or whose source changed, must come from Fedora's own repositories or Luft's and be plain, and so must every package of the merged build that the change takes away, as noted when it was built. A package is plain when none of its files is setuid, setgid or has file capabilities, it provides no `user()`, `group()` or `groupmember()`, and it has nothing but folders where the system finds what it runs as root or who may do what.
2. Before the image is made, from the list of what it will hold, since scriptlets can make files no header names. The build notes its privileges: every file in those places, every setuid, setgid or capable file anywhere in it, its users, groups and policy modules. They must be exactly the ones the merged build noted, so a change can neither add nor take away any.

Those places are systemd's folders in `/usr/lib` and `/etc` but for the units and generators of each account; udev, `modules-load.d`, `modprobe.d`, `tmpfiles.d`, `sysctl.d`, `binfmt.d`, `sysusers.d`, `userdb`, `kernel`, dracut, `pam.d`, `security`, `polkit-1` and NetworkManager in both; kernel, PAM and NSS modules, polkit's actions and rules, D-Bus system services and their policy, sudo's plugins, SELinux policy, certificates and the plugins of dnf and rpm in `/usr`; and `nsswitch.conf`, D-Bus, sudo, SELinux, `ld.so`, cron, SysV scripts, logrotate, SSH, certificates and dnf in `/etc`.

The first check asks for the administrator before any of the packages runs, the second catches what scriptlets make. So a program in the session can add Fedora's programs, which run with its own rights, but nothing that runs as root or hands out rights.

## Merging and settling

A build is a folder named after the composefs digest of the version it's for, with `image` and `build.json`, which says what's in it. To use it, the activation service mounts the image without a loop device, and over it an overlay that finds the contents in `objects`, read-only and without setuid programs or devices of its own. The merged `/usr` allows setuid again. The mount is at `/run/luft/system-packages/mounts/`, in a folder named by the image's inode number, and `/run/extensions/luft-system-packages` links to it. A build that's mounted never changes, since systemd wouldn't notice.

Packages are merged at the first sign-in, when `/var/lib/luft/system-packages` and `/var/cache/luft/system-packages` from the encrypted machine volume are attached. When packages are requested, or `/var/lib/extensions` or a development build has something to merge, two units take over from there:

- `luft-system-packages-unlock.service` does what a session needs before it starts, and signing in waits for it, for a minute at most. It mounts the build for the running version, merges it and every other system extension at once, since `systemd-sysext` can't run twice at the same time, and brings in users, groups, state folders, configuration, the library cache and SELinux policy.
- `luft-system-packages-start.service` runs next to the starting session. It has systemd read the packages' units, applies their udev rules, creates temporary files and starts the services that are turned on. They're started by hand because the start's targets are queued long before, so merged links pull nothing in by themselves. `Upholds=` would, but it also restarts a service someone stopped. When the other unit ran out of time, this one finishes that first.

Neither decides whether someone can sign in. A step that fails is logged and the others still run. When the packages can't be merged, the other extensions are merged without them, the session starts, and Schelf shows why next to each one. A build whose image can't be mounted is made again, and so is one that's missing or was made for another list, once the computer is online.

### Switching builds

A new build is whole before it's called `<digest>.ready`. The activation service exchanges it with the one in `<digest>`, mounts it beside the old one, moves the link, runs `systemd-sysext refresh`, settles, and starts or stops the services that changed. Then `packager` saves the list, and only after that retires the build before. So whenever the power goes, one of the two whole builds was made for the list on the drive, and that's the one the next sign-in takes, without a network.

When anything fails, the two are exchanged back, the link goes to the build before, which is still mounted, and the new one is retired. A service that can't start yet, such as PostgreSQL's before its database is set up, is the exception: that's logged and the packages stay.

Merging puts a new `/usr` in place, and programs already watching `/usr/share/applications`, such as Roof's app list, keep watching the old one. So settling links the packages' menu entries into `/run/luft-system-packages/share/applications`, which the session adds to `XDG_DATA_DIRS`. That folder is there from startup and anyone can read it, so every app's GIO watches it: a new app turns up in Start and Schelf as soon as it's in, an updated one is linked anew so its entry is read again, and a removed one leaves. Icons need no export, since Roof looks at `/usr/share/icons` and `/usr/share/pixmaps` again whenever the apps change. Luft's own programs that keep running from the old `/usr` are still told apart from others, as [Who an app is](/inside/security/identity/#telling-them-apart) describes.

### Freeing space

Nothing deletes a build directly. A replaced one moves to `retired`, and a cleanup before each build, after each change and with the metadata timer deletes what can't be in use: unfinished builds, and retired ones that weren't mounted since the start. Programs that started from a build keep opening its files until the restart, so what it alone needs is freed after that. Then every object no remaining image names goes. The folder `objects/new` is there while objects may be left over, so a cleanup that was cut off is finished by the next one, and one with nothing to do only looks at a few folders. One that fails, as when a retired image can't be read, is logged and holds back no change.

### Damage

btrfs counts the blocks it couldn't read or that don't match their checksum. When that count has grown since `packager` last noted it in `damage`, the next update builds every version's packages from nothing, reads each stored object the builds need and writes the broken ones again. Then it notes the new count.

### Libraries

The signed image supplies the library cache and hardware database at startup. For packages with libraries, a cache that covers both is made once for each build, kept with it, and mounted read-only from memory over the signed one.

### Configuration in signed folders

Folders of `/etc` such as `profile.d`, `cron.daily` and `sysconfig` always come from the signed image and are read-only, so the packages' files can't be copied into them. Instead they're copied to `/run/luft/system-packages/etc`, labelled, and shown on top of the image's folder with a read-only overlay in which the image's files win. A folder the image doesn't have gets an empty one to mount on. Files in `/etc/pki/tls` other than certificates are left out.

Shutting down with an update waiting merges `/etc` into the new version's. `luft-system-packages-withdraw.service` takes the overlays and empty folders away before that, so nothing of the packages ends up in it.

### State on the encrypted volume

The folders packages keep in `/var/lib`, `/var/cache`, `/var/log`, `/var/spool` and `/var/opt` are on the encrypted machine volume, mounted at their usual paths before the services start. These are the folders among those noted in `footprint.json` ([below](#removing)) that a package brings, that tmpfiles.d or a unit's `StateDirectory=` and its kind make, or that are named after a package or service that runs. The folder of a service with `DynamicUser=` is mounted in `/var/lib/private`, where systemd keeps it. What a service writes anywhere else in `/var` isn't encrypted.

The folder on the public partition only holds the place, so someone with the drive could swap it, or one it's in, for a link to have the service write somewhere else. When the encrypted volume has that folder, the link is removed, even from a folder locked with `chattr`, and the encrypted folder is mounted as usual. When it doesn't, the link may be the administrator's: it stays, nothing is made for it on the encrypted volume, and the journal says that the folder isn't encrypted.

When a folder can't be mounted at the first sign-in, the services that store something in it can't start until the next restart, neither by hand nor through a socket or another service. The journal names each service and its folder. Luft gives those services a drop-in in `/run/systemd/system` with an `AssertPathExists=` that never holds. They are the services whose unit sets or mentions the folder, and those it's named after. If that's none, every service that isn't known to use another encrypted folder waits. When `footprint.json` can't be read, all services of packages with folders on the encrypted volume wait.

### Services from elsewhere

Services in `/usr/local/lib/systemd/system`, and those of other system extensions, such as a game's anti-cheat, get their folders on the encrypted volume the same way. So do the folders listed in `/usr/local/etc/luft/encrypted-folders`. If one has files on the public partition and none on the encrypted volume yet, as after an installation, they move over before the service starts. When they would take the space Luft keeps free, they stay where they are, and the service waits like any other whose folder can't be mounted.

systemd queues its targets before the volume opens, when it can't see units in `/usr/local` yet. After the first sign-in, `luft-system-packages-start.service` makes the accounts in `/usr/local/lib/sysusers.d`, has systemd read its units again and starts what the `.wants` and `.requires` folders link to, for targets that are reached or still being started.

An extension with files of its own in `/usr/local` replaces the image's link to `/var/usrlocal` with a folder. Luft then mounts an overlay there that shows the extension's files and the administrator's together, and what's installed goes to the administrator's. An extension that `systemd-sysext refresh` adds while someone is signed in hides the administrator's programs until the next start.

## Removing

Before a build is merged, `footprint.json` notes every path it declares that doesn't exist yet: package files in `/etc` and `/var`, tmpfiles.d entries, `StateDirectory=` and the folders daemons conventionally make for themselves, named after a package or unit. Users and groups are noted the same way. When a package leaves the list, whatever is noted and no longer declared is deleted, on the encrypted volume too, after ending what still runs as those users. Paths that existed before are never touched, and what fails to go stays noted, so removing again finishes the job.

Nothing is deleted at any other time, not even when an update's build stops declaring a folder. A removal deletes nothing either while a package that's still wanted is missing from the new build, and leaves what the build before didn't declare, such as the data of a package that already had to be left out. What Luft itself has come to bring since, going by the image's package database and sysusers.d files, is no longer noted. What a daemon makes where nothing names it, such as the empty `/etc/cni/net.d` Docker's containerd leaves, also stays: deleting by guesswork, such as every path a program mentions, would sooner or later delete another program's files.

## SELinux policy

The policy's module store is in `/etc/selinux/targeted/active`, part of the image. Running `semodule` on the computer would rebuild the policy in `/etc`, and those changed files would then win bootc's three-way merge at every update, so the image's policy would stop being updated.

Instead, scriptlets see SELinux as on in the sandbox, so `semodule -i`, as in Docker CE's scriptlet, writes into the build root's copy of that version's store, with the computer's own `*.local` customisations copied in first. When modules were added, `semodule -B` builds the binary policy into the extension, and settling loads it into the kernel. Nothing in `/etc` changes, and each version's build comes from that version's store, so the image's policy updates keep arriving with the modules on top. A module added by hand, or a later `setsebool -P`, reloads `/etc`'s policy without the packages' modules until the next start.

## Software sources

Schelf fetches a source as the user, from a `.repo` file's address, `copr:owner/project` or a vendor it knows by name, with every key `gpgkey` names over HTTPS. `DescribeRepository` checks it without changing anything, so Schelf shows the result before anyone is asked for a password.

- Only enabled sections are kept. Each must have `gpgcheck` on, name a key and reach its server over HTTPS.
- `priority` and `cost` are dropped, so a source can't put itself ahead of Fedora or another source. Between sources, the newest version of a package wins.
- Each key is imported into a throwaway rpm database, so one rpm wouldn't accept, such as a key bound with SHA-1, is refused now rather than at the next build.
- A section ID another source already uses is refused.

`AddRepository`, which needs an administrator, checks the same file and keys again and writes it back with only the settings that choose where packages come from, pointing at the keys as they were shown. A source can't change its key later. `RemoveRepository` rebuilds without the source and the packages that came from it, and only then deletes its file and keys.

A package file opened in Schelf becomes a system package. When it brings a repository, a `.repo` file among its files or one its scriptlets write with `cat > FILE <<EOF`, as 1Password's and Chrome's do, Schelf shows that source like any other, adds it and installs the package by name from it, so later builds take the source's newest version. A package without a source goes in by itself through `InstallFile`, which takes the file as a descriptor and keeps a copy only root can read.

## Updates

A change returns once the running system has the new set, and only then builds it for the other versions on the computer, in the same service, holding its lock, so the next change waits for that.

When `updater` finishes downloading an update or a switch to the other image, it calls `Rebuild`, and the system packages are built for the staged version before the download reports finished. A restart in the middle stops the build, and the new version builds its packages once it's online. `packager` asks the updater which versions are booted, staged or kept to go back to, and retires the builds of all others.

When the updater checks on its schedule, at most once a day, and downloads nothing, it calls `Update`: for every version on the computer, the list is resolved again and rebuilt only when a version changed. Schelf calls it too when someone updates their system packages, which needs `com.lantharos.packages.tools`; it finds newer versions by asking the computer's own `dnf`, which sees Fedora's repositories and the added sources, for the newest version of each requested package. A newer version can need newer versions of packages in the image, which the build never replaces, so it stays out. Schelf remembers, with the running image's digest, the versions still missing after it ran `Update`, and stops offering exactly those until another image boots or a newer version arrives. The running version's new build goes in the way an install does, restarting services whose package changed, with the build before put back on failure. So fixes from Fedora and added sources arrive as often as Luft looks for updates.

## What's refused

[System packages](/system/system-packages/) lists what can't be one. Kernel modules are the hard limit: Luft starts with Secure Boot and `lockdown=integrity`, so the kernel enforces module signatures, the only key shim trusts is Luft's, whose private half isn't on the computer, and Luft has no way to enroll a local key. SELinux modules that replace or remove one of Luft's are refused at any priority, and so are packages Luft already has, or newer versions of them, since the extension would hide part of the system.

## Security

The extensions aren't signed. They're built on the computer, as root, from packages whose signatures were checked against Fedora's keys, the one in Luft's image or a key an administrator saw and accepted, into a folder only root can write. Signing them with a key kept on the computer would protect nothing more: anyone who could replace the build could sign a new one, or change `/etc` instead. Only root can look into the folders with the builds and objects, since a package can bring files that only root may read. `systemd-sysext` would merge unsigned images from `/var/lib/extensions` and `/run/extensions`; Luft only ever links its own build.

System packages leave measured startup alone. They're merged after the startup image has unlocked the disk, and nothing is measured for them, so PCRs 7, 11, 13 and 15 read the same with and without them, and the TPM unlocks the disk either way.
