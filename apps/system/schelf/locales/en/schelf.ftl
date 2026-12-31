-schelf = Schelf
-luft = Luft

## The heading at the top of each page

title-back = Back
title-discover = Discover
title-installed = Installed
title-updates = Updates
title-extensions = Extensions
title-popular = Popular
title-updated = New and updated
# $query is what was searched for
title-search = Results for “{ $query }”
title-sources = Software sources
# $project is the app being published and $version one of its releases
title-release = { $project } { $version }

## Sidebar

sidebar-search = Search apps
# In the search field while Installed or Updates is open
sidebar-search-installed = Search your apps
sidebar-discover = Discover
sidebar-installed = Installed
sidebar-updates = Updates
sidebar-extensions = Extensions
sidebar-account = Account

## Pieces shared by several pages

access-title = What it can access
# Under an app's name in a grid of apps
tile-installed = Installed
shelf-see-all = See all
progress-cancel = Cancel
consent-cancel = Cancel
consent-install = Install
consent-flathub-title = Install { $name }?
consent-flathub-description = { $name } runs in a sandbox, but asks for more than most apps need. It can use:

## Categories in the sidebar

category-office = Productivity
category-graphics = Graphics & Photos
category-audiovideo = Audio & Video
category-game = Games
category-development = Developer Tools
category-education = Education
category-science = Science
category-network = Internet
category-utility = Utilities
category-system = System

## Screenshots of an app

# $number counts the screenshots from 1, for a screenshot without a caption
screenshots-numbered = Screenshot { $number }
screenshots-one = Screenshot
screenshots-close = Close
screenshots-previous = Previous screenshot
screenshots-next = Next screenshot

## What an install, update or removal is doing; .named is the same with the app's name, as $name

operation-installing = Installing
    .named = Installing { $name }
operation-removing = Removing
    .named = Removing { $name }
operation-updating = Updating
    .named = Updating { $name }
operation-waiting-install = Waiting to install
    .named = Waiting to install { $name }
operation-waiting-remove = Waiting to remove
    .named = Waiting to remove { $name }
operation-waiting-update = Waiting to update
    .named = Waiting to update { $name }
operation-preparing = Getting ready
    .named = Getting ready { $name }
operation-downloading = Downloading
    .named = Downloading { $name }
# $done and $total are sizes, such as 12 MB of 84 MB
operation-transferred = { $done } of { $total }
# Position of the operation in the current queue, alongside its percentage
operation-position = ({ $index }/{ $total })
# $count is how many more installs, updates or removals wait after this one
operation-more-waiting = { $count ->
    [one] { $count } more waiting
   *[other] { $count } more waiting
}

## Where an installed app came from

source-store = schelf.store
source-store-extension = Extension from schelf.store
source-file = Installed from a file
source-folder = Installed from a folder
source-store-tool = Command-line tool from schelf.store
source-ubuntu = Made for Ubuntu
source-system = Part of the system
# $origin is the software source it came from, such as RPM Fusion
source-system-from = Part of the system, from { $origin }
source-flathub = Flathub

## What a Flatpak app can reach, from the permissions it declares

permission-files-read-only = Read only
permission-files-read-write = Read and change
permission-all-files = All files
permission-home = Your home folder
permission-folder-downloads = Downloads
permission-folder-documents = Documents
permission-folder-pictures = Pictures
permission-folder-music = Music
permission-folder-videos = Videos
permission-folder-desktop = Desktop
permission-folder-public = Public
permission-folder-templates = Templates
permission-other-folders = Other folders
permission-outside-sandbox = Outside its sandbox
permission-outside-sandbox-description = It can start programs or reach services with your full permissions.
permission-internet = Internet
permission-internet-description = It can go online.
permission-all-devices = All devices
permission-all-devices-description = Including cameras, microphones and USB devices.
permission-usb = USB devices
permission-usb-description = It can use the USB devices plugged into this computer.
permission-serial = Serial devices
permission-serial-description = It can talk to boards and other devices on a serial port.
permission-input = Game controllers
permission-input-description = It can read controllers and other input devices.
permission-x11 = Older apps' windows
permission-x11-description = It can use X11, where apps can see each other’s windows and what you type in them.
permission-microphone = Microphone
permission-microphone-description = It can record sound, from the microphone and from what this computer plays.
permission-camera = Camera
permission-camera-description = It can use the cameras of this computer.
permission-windows = Your windows
permission-windows-description = It can record any window and show notes over full-screen games.
permission-sound = Sound
permission-pulseaudio-description = It can play sound and may be able to record it.
permission-playback-description = It can play sound.
permission-secrets = Saved passwords
permission-secrets-description = It can use the passwords stored on this computer.
permission-keys = Your keys
permission-keys-description = It can use your SSH or GPG keys.
permission-printers = Printers
permission-printers-description = It can print directly.
permission-none = No special access
permission-none-description = It runs separated from your files and other apps.
permission-session-bus = Talks to other apps
permission-session-bus-description = { $count ->
    [one] It can reach { $count } other service on your desktop.
   *[other] It can reach { $count } other services on your desktop.
}

## What an extension can do once installed, shown as a list and, through .needs, inside a sentence such as "which it needs to play sounds and type into other apps"

extension-access-wallpaper = Wallpaper
    .needs = draw over the wallpaper
extension-access-quick-settings = Quick settings
    .needs = add tiles to quick settings
extension-access-taskbar = Taskbar
    .needs = add buttons to the taskbar
extension-access-search = Search
    .needs = add results to search
extension-access-notifications = Notifications
    .needs = send notifications
extension-access-weather = Local weather
    .needs = see the weather where you are
extension-access-location = Rough location
    .needs = see roughly where you are
extension-access-media = What's playing
    .needs = see and control what's playing
extension-access-popups = Panels and windows
    .needs = show panels and small windows
extension-access-typing = Typing into apps
    .needs = type into other apps
extension-access-sounds = Sounds
    .needs = play sounds
extension-access-audio-levels = Music levels
    .needs = follow the beat of what's playing
extension-access-calls = When you call
    .needs = know when you're in a call
extension-access-locked-sounds = Sounds while locked
    .needs = keep playing sounds while the screen is locked
extension-access-input-sounds = Typing sounds
    .needs = play a sound when you type and click, without seeing your keys
extension-access-do-not-disturb = Do Not Disturb
    .needs = hold back notifications for a while
extension-access-screen-effects = Screen effects
    .needs = draw over and change how your windows and the whole screen look
extension-access-clipboard = Copying to clipboard
    .needs = copy to your clipboard
extension-access-file-actions = Menus in Rover
    .needs = add to the menu of files and folders in Rover
extension-access-calendar = Calendars
    .needs = see your calendars and add one of its own
# $hosts lists the websites it connects to
extension-access-network = Connect to { $hosts }
# $ports lists the network ports it listens on
extension-access-listen = { $count ->
    [one] Take connections from devices on your network, on port { $ports }
   *[other] Take connections from devices on your network, on ports { $ports }
}
    .needs = take connections from devices on your network
# Shown above the websites or ports it uses
extension-access-internet = Internet
extension-access-devices = Nearby devices
extension-access-ports = { $count ->
    [one] Port { $ports }
   *[other] Ports { $ports }
}
extension-access-helper = Its own program
extension-access-basics = Only the basics
extension-inside-luft-input = Your typing and screen
extension-inside-luft-anything = Anything { -luft } can do

## What an app with full access can do, listed before giving it

full-access-files = All your files
full-access-devices = Every device
full-access-clipboard = Everything you copy
full-access-keyring = Saved passwords
full-access-programs = Starting any program

## Who checked who made an app, under its name

# $name is the website or account Flathub verified, such as gimp.org
verified-as = Verified as { $name }
verified-flathub = Verified as Flathub
verified-store = Verified by schelf.store

## Removing an app

remove-title = Remove { $name }?
remove-extension = { $name } will be removed from your desktop.
# $folder is the folder the app's file is kept in
remove-appimage = Its file in { $folder } is deleted too.
remove-app = Your files and settings stay.
remove-folder = Its folder is deleted. Your files and settings stay.
remove-system = { $name } is removed for everyone, with its settings.
remove-flatpak = { $name } will be removed from this computer and loses the drives and folders you gave it. Your files and settings stay.
remove-cancel = Cancel
remove-confirm = Remove

## When an app didn't start

open-failed-title = { $name } didn't start
# What the app needs that's missing; $name is the library, program or module, such as libgtk-3.so.0
open-failed-need = { $kind ->
    [library] the library { $name }
    [program] the program { $name }
    [perlModule] the Perl module { $name }
    [pythonModule] the Python module { $name }
   *[typelib] the GObject bindings of { $name }
}
# $needed is what it needs, from open-failed-need; $package is the package that has it
open-failed-missing-package = It needs { $needed }, from the { $package } package.
open-failed-missing = It needs { $needed }, which { -luft } can't add.
open-failed-crashed = It crashed right after it started.
open-failed-closed = It closed right after it started.
open-failed-output = The last it wrote before closing:
open-failed-cancel = Cancel
# $name is the package to add
open-failed-add = Add { $name }
open-failed-close = Close

## Asking before adding a software source

source-trust-add = Add source
# $name is the software source, such as RPM Fusion
source-trust-title = Trust { $name }?
source-trust-description = Its packages can change anything on this computer.
source-trust-keys = { $count ->
    [one] Its packages are checked against this key:
   *[other] Its packages are checked against these keys:
}

## Asking before installing an opened file

# $reason is the app's own words for why it needs full access
# $name is the package's name

## Details of an opened file

file-details = Details
file-made-by = Made by
file-version = Version
file-size = Size
file-license = License
# Where a Flatpak file installs from
file-source = Source
# The runtime a Flatpak app needs
file-needs = Needs
file-needs-description = Installed from Flathub along with it.
file-updates-from = Updates from
file-updates = Updates
file-updates-bundle = Install a newer file when one comes out.
file-updates-deb = From its maker's software source if it adds one. Otherwise, install a newer file.
file-installs-to = Installs to
file-installs-to-ubuntu = Runs in an Ubuntu space, a few hundred MB the first time.
file-installs-to-appimage = Kept up to date when { -schelf } can.
file-installs-to-system = For everyone on this computer, updated with { -luft }.
file-your-account = Your account
# Installs for the whole computer, as opposed to your account
file-system = System
file-file = File
# $name is the package and $source the software source it comes with
file-source-updates = { $name } installs from { $source }, so it keeps getting updates.
file-source-added = It's one of your software sources already.
file-source-adds = Adds it to your software sources.
file-source-unusable = Brings a software source { -luft } can't use.

## Signing in to schelf.store

account-sign-in-title = Sign in to schelf.store
account-sign-in-description = Get the apps you were invited to try.
account-approve-title = Approve in your browser
account-approve-description = Approve it if the page shows this code.
account-declined = The sign-in was declined in the browser.
account-expired = The code ran out before it was approved.
account-no-invitations = You aren't invited to anything yet.
account-sign-in = Sign in
# Opens the sign-in dialog again after a sign-in ended
account-sign-in-again = Sign in…
account-try-again = Try again
account-sign-out = Sign out
account-done = Done
account-cancel = Cancel
account-open-page = Open the page again
account-ended = Your schelf.store sign-in ended
account-ended-description = Sign in to keep what you were invited to.
account-lost-several = You no longer have access to some apps
# $channel is the name of the version, such as Beta; $name is the app
account-lost = You no longer have { $name } { $channel }
account-lost-description = You get the public versions from now on.
account-close = Close
account-not-now = Not now

# Shown instead of installing when the person's organization doesn't allow it
schelf-managed = Managed by your organization
schelf-managed-downloaded = Your organization doesn't allow downloaded apps

## Discovery and app management

title-forward = Forward
discover-picks = Our picks
discover-desktop = For your desktop
discover-show = View app
discover-play = Try it
discover-stop = Stop preview
product-change-channel = Change channel…
product-unavailable = No compatible release
product-unavailable-channel = No compatible release on { $channel }
feature-magpie = Open photos, films, music and PDFs.
feature-easel = Edit pictures or sketch on a whiteboard.
feature-strays = Little companions for your desktop.
store-preview = Nothing can be changed in this preview
store-update-group = Update packages
store-debian = Debian packages
store-more = Show more
store-empty = No apps in this category.
store-no-packages = No packages installed
store-no-extensions = No extensions here yet.
store-follow = Follow channel
store-no-sources = No software sources added.
store-review-source = Review source
store-extension-on = Use on the desktop
store-extension-settings = Extension settings
store-permissions = Permissions
store-start-windows = Start and windows
store-pin-to-start = Pin to Start
store-float-when-tiling = Float when tiling
store-see-through = See-through windows
store-on = On
store-off = Off
store-remote-trust = Only add it if you trust whoever runs it.
store-app-id = App ID
store-branch = Branch
store-signature = Signature
store-ubuntu = Ubuntu space
store-refresh-account = Refresh invitations
store-verified = Verified publisher
store-install-location = Location
store-copy-path = Copy path
store-projects = Projects
store-release-submitted = Submitted { $date }
store-release-approved-later = Submitted { $date }, approved by { $by } on { $approved }
store-rollout-confirm = { $action } · { $version }
store-promote = Offer on { $channel }
store-refresh-developer = Refresh publisher details
