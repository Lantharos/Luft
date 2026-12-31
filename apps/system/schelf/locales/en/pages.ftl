## An app's page: the header and its buttons

app-from-flathub = From Flathub
app-from-fedora = From Fedora
# $developer is who made the app
app-made-by = Made by { $developer }
app-withdrawn = No longer available on { -schelf }
app-remove = Remove
# Verb: starts the app
app-open = Open
app-install = Install
app-download = Download
# $version is a Luft version, such as 1.4
app-needs-luft = Needs { -luft } { $version } or newer
app-needs-review = Waiting for schelf.store's approval
# $needs lists what it couldn't do in a sandbox, such as "type into other apps and play sounds"
app-needs-review-lacks = It needs to { $needs }, which a sandbox doesn't allow.
app-newest-needs-luft = The newest version needs { -luft } { $version }
app-runs-on-luft = Runs on { -luft } { $version } and newer
# $version is the app's version
app-whats-new = What's new in { $version }

## An app's page: what it can do

app-abilities = What it can do
app-abilities-inside-luft = Runs inside { -luft }, approved by schelf.store
app-full-access = Full access
# $reason is the developer's own explanation, in their words
app-full-access-declared = “{ $reason }”

## An app's page: details

app-details = Details
app-version = Version
app-size = Size
# Above how much there is to download, such as 38 MB
app-download-size = Download
# $size is a size such as 84 MB
app-size-on-disk = { $size } on disk
app-size-download = { $size } to download
app-source = Source
# $source is where it came from, such as Flathub
app-source-for-you = { $source }, for you only
app-source-for-everyone = { $source }, for everyone on this computer
app-commands = Commands
app-services = Services
# $name is the package's name
app-services-title = What { $name } starts with the computer
app-license = License
app-license-proprietary = Proprietary
app-website = Website
# Verb: opens the website
app-visit = Visit

## An app's page: versions

app-channel = Channel
app-channel-with-luft = Same as { -luft }
app-channel-beta = Previews of the next version
app-channel-nightly = The newest code, often daily. It can break.
# $developer is who made the app
app-channel-invited = For people { $developer } invited
app-channel-invited-anyone = For people the developer invited
# $ended is the channel that ended and $channel the one it follows now, such as Beta and Stable
app-channel-ended = { $ended } has ended, so this follows { $channel }
# $channel is the channel Luft itself follows
app-channel-luft = Now { $channel }
# $channel is a channel's name as the developer wrote it, such as beta
app-channel-newest = The newest version is { $channel }.
app-channel-keep-ended = You keep the version you have until a newer one is out on { $channel }.
app-channel-keep-stable = You keep this version until a stable one is newer.

## An app's page: name and icon

app-name-and-icon = Name and icon
app-name = Name
app-icon = Icon
app-symbolic-icon = Symbolic icon
app-icon-reset-title = Use the app's own icon
# Button that saves the new name
app-rename-confirm = Rename

## An app's page: notifications

app-notifications = Notifications
app-notifications-allow = Allow notifications
app-notifications-banners = Banners
app-notifications-banners-description = Pop up on screen when they arrive
app-notifications-sound = Sound
app-notifications-sound-description = Automatic stays quiet when the app plays its own sound
app-notifications-sound-automatic = Automatic
app-notifications-sound-luft = { -luft }’s sound
app-notifications-sound-app = The app’s own
app-notifications-sound-none = None
app-notifications-dnd = During Do Not Disturb
app-notifications-dnd-description = Urgent means alarms and calls
app-notifications-dnd-never = Never
app-notifications-dnd-urgent = Urgent only
app-notifications-dnd-always = Always
app-notifications-keep = Keep in the list
app-notifications-keep-description = Otherwise they go once their banner closes
app-notifications-lock-screen = On the lock screen
app-notifications-lock-screen-hidden = Off under Privacy in Settings
app-notifications-lock-screen-content = Content on the lock screen

## An app's page: full access

app-full-access-consent-title = Give { $name } full access?
app-full-access-consent-confirm = Give full access

## An app's page: what a sandboxed app can use

# $name is the app's name
app-sandbox-title = What { $name } can use
app-sandbox-microphone = Microphone
app-sandbox-camera = Camera
app-sandbox-downloads = Downloads folder
app-sandbox-x11 = X11, for older apps
# $name is the app's name
app-restart-named = Restart { $name }

## An app's page: drives and folders

app-places = Drives and folders
# A drive with no name of its own; $size is its size, such as 64 GB
app-places-drive-unnamed = { $size } drive
app-places-drives = Drives
app-places-give-drive = Give a drive…
app-places-unplugged = Not plugged in
app-places-read-only = Read only
# $place is a drive's name or a folder's path
app-places-stop-sharing = Stop sharing { $place }
app-places-folders = Folders
app-places-add-folder = Add folder…
app-places-give-title = Give { $name } a drive
app-places-read-only-switch = Only let it read
app-places-no-drives = No other drives are plugged in

## An app's page: where it comes from

app-provenance-built = Built on GitHub Actions
app-provenance-built-description = Checked by schelf.store
# $repository is a GitHub repository such as owner/app
app-provenance-built-repository = From { $repository }
# $commit is a short commit hash such as 1a2b3c4
app-provenance-built-commit = From { $repository } at { $commit }
app-provenance-run = See the build
app-provenance-uploaded = Uploaded by the developer
app-provenance-uploaded-description = Only the developer knows how it was made.
app-provenance-source = Source code

## An app's page: notices from schelf.store

# $name is the app's name
app-pulled = schelf.store pulled { $name }
app-warning = schelf.store has a warning about { $name }
# After schelf.store's reason for pulling it, in $reason
app-pulled-description = { $reason } It can't start any more.
app-replaced = Replaced by { $name }
app-replaced-open = Open { $name }

## Asking before installing from schelf.store

# $name is the app's name
app-consent-inside-title = Let { $name } run inside { -luft }?
app-consent-inside-description = schelf.store approved { $name } to run inside { -luft } instead of in its sandbox. There it can:
app-consent-inside-confirm = Run inside { -luft }
app-consent-install-title = Install { $name }?
app-consent-update-title = Update { $name }?
# $replacement is the app that takes the place of $name
app-consent-replace-title = Replace { $name } with { $replacement }?
app-consent-update-description = This version of { $name } asks for more than before. It can use:
app-consent-approved = schelf.store approved { $name } to run inside { -luft }. It can:
app-consent-extension-sandboxed = { $name } runs in a sandbox. It can only:
app-consent-sandboxed = { $name } runs in a sandbox. It can use:
app-consent-install-full-title = Install { $name } with full access?
app-consent-update-full-title = Update { $name } with full access?
# $replacement is the app that takes the place of $name
app-consent-replace-full-title = Replace { $name } with { $replacement }, with full access?
# $reason is the developer's own explanation, in their words
app-consent-full-declared = { $name } asks to run outside a sandbox: “{ $reason }” There it can do all of this without asking.
app-consent-full-unsandboxed = { $name } doesn't run in a sandbox, so it can do all of this without asking.
app-consent-full-declared-file = { $name } asks to run outside a sandbox: “{ $reason }” There it can do all of this without asking. You can take full access away on its page later.
app-consent-full-unsandboxed-file = { $name } doesn't run in a sandbox, so it can do all of this without asking. You can take full access away on its page later.
app-consent-install = Install
app-consent-update = Update
app-consent-replace = Replace
app-consent-install-full = Install with full access
app-consent-update-full = Update with full access
app-consent-replace-full = Replace with full access
# $size is a size such as 84 MB
app-consent-size = { $size } to download

## Discover

discover-offline = schelf.store can't be reached right now
# When a category or another page of the store can't be loaded
browse-failed = This page can't be loaded right now
product-failed = Nothing to read about this app right now

## Installed

installed-show = Show
installed-apps = Apps
installed-packages = Packages
installed-extensions = Extensions
installed-kind = Kind of app
installed-kind-any = Every kind
installed-kind-store = From schelf.store
# Apps installed from a folder, such as one an archive held
installed-kind-folder = From a folder
installed-sources = Software sources
installed-empty = No apps here yet.
installed-extensions-failed = Your extensions can't be listed right now
installed-empty-packages = Tools and packages you install from Fedora, your software sources and schelf.store show up here.
# How many are shown, under the filter that's picked
installed-count-apps = { $count ->
    [one] { $count } app
   *[other] { $count } apps
}
installed-count-packages = { $count ->
    [one] { $count } package
   *[other] { $count } packages
}
installed-count-extensions = { $count ->
    [one] { $count } extension
   *[other] { $count } extensions
}
# $size is how much room they take together, such as 2.4 GB
installed-count-apps-size = { $count ->
    [one] { $count } app · { $size }
   *[other] { $count } apps · { $size }
}
installed-count-packages-size = { $count ->
    [one] { $count } package · { $size }
   *[other] { $count } packages · { $size }
}
installed-count-extensions-size = { $count ->
    [one] { $count } extension · { $size }
   *[other] { $count } extensions · { $size }
}
# $services lists the services an installed package runs
installed-runs = Runs { $services }
# Verb: starts the app
installed-open = Open
# $name is the app's name
installed-more = More for { $name }
installed-details = Details
installed-remove = Remove

## Search

search-apps = Apps
# When the store can't be searched
search-apps-unavailable = Apps can't be searched right now
# $query is what was typed into search
search-nothing = Nothing matches “{ $query }”.
# Looks for the same thing in the store, after nothing installed matched
search-store = Search the store

## Software sources

sources-add-title = Add a source
sources-source = Source
# Shown in the empty field; the first two are names people can type
sources-example = docker, google-chrome or an address
# $name is the source's name
sources-already-added = { $name } is already a software source.
# $packages lists what was installed from the source
sources-installed-from = Installed from it: { $packages }
sources-remove = Remove
sources-remove-nothing = Nothing installed comes from it.
# $packages lists what gets removed along with the source
sources-remove-packages = { $count ->
    [one] This also removes { $packages } from the system, with everything it added.
   *[other] This also removes { $packages } from the system, with everything they added.
}
sources-failed = Your sources can't be listed right now

## Updates

updates-checking = Checking for updates
updates-title = Updates
updates-none-found = No updates found
# The heading above the updates that are ready
updates-count = { $count ->
    [one] { $count } update
   *[other] { $count } updates
}
updates-failed = Updates can't be checked right now
# When some of the places apps come from didn't answer
updates-incomplete = Some updates couldn't be checked
updates-not-started = The update couldn't start
updates-up-to-date = Your apps are up to date
# The name a batch of updates shows while it runs
updates-batch = { $count ->
    [one] { $count } app
   *[other] { $count } apps
}
updates-check-now = Check now
updates-update-all = Update all
updates-system = System packages
updates-platforms = App platforms
updates-moves-inside = Approved to run inside { -luft }
updates-moves-out = No longer approved to run inside { -luft }
updates-widens = Asks for more access
# Verb: opens the app's page to look at what changed
updates-review = Review
updates-update = Update
# Above the apps whose updates install when Luft restarts into its new version
updates-with-restart = Ready for the restart
# $version is a Sabine version, such as 0.97. Sabine is what many apps run on.
updates-sabine-waiting = Sabine { $version } is waiting
# $apps lists the apps holding it back, such as Draft, Flatbed and Mailman
updates-sabine-waiting-for = Update or remove { $apps } to get it
# Above apps that the installed Sabine no longer runs, until their developers update them
updates-sabine-stranded = Waiting for updates that run on this Sabine
# $apps lists those apps, such as Easel and Mailman
updates-sabine-stranded-for = { $apps } won't open until then
app-places-choose-folder = Choose a folder
app-options-failed = These options aren't available right now
