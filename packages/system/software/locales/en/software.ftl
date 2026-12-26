## Downloads and shared failures

software-offline = You're offline, or the server couldn't be reached.
software-missing = That isn't available any more.
software-download-stopped = The download stopped before it finished.
software-cancelled = The operation was cancelled.
software-failed = Something went wrong.
software-no-space = There isn't enough free space on this computer.
software-no-lock-folder = There's no folder to keep the software lock in.
software-no-home = There's no home folder.
software-invalid-name = That isn't a valid name.
software-name-taken = Another app already uses this name in the app menu.
software-app-gone = That app isn't installed any more.
# $path is a file or folder
software-not-removed = { $path } couldn't be removed.
software-drive-gone = That drive isn't plugged in any more.

## AppImages

software-appimage-unknown = This file isn't an AppImage this computer can open.
software-appimage-no-start = This AppImage doesn't say how to start it.
software-appimage-update-incomplete = This app's update information is incomplete.
software-appimage-update-insecure = This app's updates aren't offered over a secure connection.
software-appimage-update-no-releases = No releases were found.
software-appimage-update-not-included = The latest release doesn't include this AppImage.
software-appimage-update-damaged = The download was damaged. Try again.
software-appimage-update-unsigned = The update isn't signed by this app's publisher.
software-appimage-update-unchecked = The update's signature couldn't be checked.

## What an app asks of its sandbox in its manifest

# $error is why, in English
software-declaration-unreadable = What it asks of its sandbox can't be read: { $error }
software-declaration-no-reason = An app that asks to run unsandboxed has to say why.
software-declaration-stray-reason = A reason only goes with unsandboxed = true.
# $folder is a folder as the manifest names it, such as xdg-documents
software-declaration-folder = { $folder } isn't a folder an app can ask for.
# $device is a device as the manifest names it, such as kvm
software-declaration-device = { $device } isn't a device an app can ask for.
# $name is a D-Bus name, such as org.freedesktop.Notifications
software-declaration-talk = { $name } isn't a name an app can be given.
# $name is a D-Bus name, such as org.mpris.MediaPlayer2.example
software-declaration-own = { $name } isn't a name an app can own.
# $access is what the manifest asks for
software-declaration-windows = { $access } isn't something an app can do with windows.

## Apps in a folder

software-folder-no-app = This folder doesn't hold an app.
# $path is a file or folder
software-folder-not-copied = Couldn't copy { $path }.

## Flatpak

software-flatpak-missing = Flatpak isn't installed.
software-flatpak-not-started = Flatpak didn't start.
software-flatpak-stopped = Flatpak stopped unexpectedly.
software-flatpak-unreachable = Couldn't reach the app source. Check your connection and try again.
software-flatpak-refused = Permission to change the system's apps wasn't given.
software-flatpak-not-offered = That isn't available from this source.

## Debian packages and the Ubuntu they run in

software-deb-damaged = This package file is damaged or isn't a Debian package.
# $file is the name of a part of the package
software-deb-unknown-packing = This package is packed in a way Schelf can't read ({ $file }).
# $architecture is a processor type, such as arm64
software-package-other-computer = This package is made for { $architecture } computers, not this one.
software-ubuntu-not-started = Ubuntu couldn't start.
software-ubuntu-no-account = Your account couldn't be found.
software-ubuntu-lacks = It needs software that Ubuntu doesn't have, so it can't be installed here.
software-ubuntu-unreachable = Couldn't reach Ubuntu's software sources. Check your connection and try again.
software-ubuntu-unverified = Ubuntu's download didn't match what Ubuntu signed, so it wasn't used.
software-ubuntu-unchecked = Ubuntu's download couldn't be checked.
software-ubuntu-not-unpacked = Ubuntu couldn't be unpacked.
software-ubuntu-no-processor = Ubuntu isn't made for this computer's processor.

## System packages and their sources

software-package-damaged = This package file is damaged or isn't meant for this computer.
software-package-unreadable = The package's files couldn't be read.
# $file is a file inside the package
software-package-not-text = { $file } isn't text.
# $file is a file inside the package
software-package-file-unreadable = { $file } couldn't be read from the package.
software-packages-stopped = The system packages service stopped unexpectedly.
software-needs-encrypted-volume = This computer doesn't have the encrypted volume Luft keeps packages and extensions on.
# Where a system package came from, next to names such as Fedora
software-origin-file = Package file
software-fedora-unreachable = Couldn't reach Fedora's software sources. Check your connection and try again.
# $project is what the person typed after copr:
software-source-not-copr = { $project } isn't a COPR project. Name one as copr:owner/project.
# $address is a web address
software-source-insecure-key = The key at { $address } can't be fetched securely, so this source can't be checked.
software-source-insecure = Software sources have to be fetched over HTTPS.
# $source is what the person typed and $known a list of names, such as docker, vscode
software-source-unknown = { $source } isn't a software source Luft knows. Give the address of its .repo file, copr:owner/project, or one of { $known }.

## Updates of Luft

software-not-an-image = This computer didn't start from a system image.
software-updates-not-from-image = This system doesn't get its updates from an image.
software-update-unreachable = Couldn't reach the update server. Check your connection and try again.
software-updater-stopped = The update service stopped unexpectedly.
