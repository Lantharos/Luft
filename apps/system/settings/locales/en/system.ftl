## Date and time

settings-datetime-automatic = Set the time automatically
settings-datetime-automatic-description = Keeps the clock accurate using the internet
settings-datetime-date-and-time = Date and time
settings-datetime-automatic-zone = Set the time zone automatically
settings-datetime-automatic-zone-description = Follows your location when you travel
settings-datetime-automatic-zone-location-off = Turn on location services in Privacy to use this
settings-datetime-zone = Time zone
# $place is a country, $offset is like UTC+2
settings-datetime-zone-description = { $place } · { $offset }
settings-datetime-clock = Clock
settings-datetime-time-format = Time format
settings-datetime-format-24h = 24-hour
settings-datetime-format-12h = AM/PM
settings-datetime-seconds = Show seconds
settings-datetime-weekday = Show the day of the week
settings-datetime-week-start = Week starts on
settings-datetime-week-start-automatic = Automatic
settings-datetime-week-start-monday = Monday
settings-datetime-week-start-sunday = Sunday
# $day is a weekday name, like Monday
settings-datetime-week-start-regional = { $day }, from your region
settings-datetime-set-title = Set date and time
settings-datetime-previous-month = Previous month
settings-datetime-next-month = Next month
settings-datetime-hour = Hour
settings-datetime-minute = Minute
# Screen-reader label of the AM/PM choice
settings-datetime-day-period = Morning or afternoon
# Screen-reader labels of the arrows of a time field; $label is Hour or Minute
settings-datetime-increase = Increase { $label }
settings-datetime-decrease = Decrease { $label }
settings-datetime-set-failed = The date and time couldn’t be changed.
settings-datetime-cancel = Cancel
# Button, verb: apply the chosen date and time
settings-datetime-set = Set
settings-datetime-zone-search = Search for a city or country
settings-datetime-zones = Time zones
# Shown instead of a country for the UTC time zone
settings-datetime-utc = Coordinated Universal Time
settings-datetime-zone-no-match = No matching places
settings-datetime-zone-failed = The time zone couldn’t be changed.

## Users

settings-users-picture = Change your picture
# Shown over the account picture on hover
settings-users-picture-edit = Edit
settings-users-account = Your account
settings-users-name = Name
settings-users-name-description = Shown when you sign in and on the lock screen
# Button, verb
settings-users-change = Change
settings-users-password = Password
settings-users-password-set = Set password
settings-users-administrator = Administrator
settings-users-standard = Standard account
settings-users-kiosk = Kiosk, managed by your organization
settings-users-one-app = Only chosen apps, managed by your organization
settings-users-others = Other people on this computer
settings-users-name-title = Change your name
settings-users-save = Save
settings-users-cancel = Cancel
settings-users-close = Close
settings-users-done = Done
settings-users-try-again = Try again
# Button, verb
settings-users-remove = Remove
settings-users-password-change-title = Change your password
settings-users-password-set-title = Set a password
settings-users-password-current = Current password
settings-users-password-new = New password
settings-users-password-new-placeholder = { $count ->
    [one] At least { $count } character
   *[other] At least { $count } characters
}
# Label of the field where the new password is typed a second time
settings-users-password-confirm = Confirm
settings-users-password-confirm-placeholder = Type it again
settings-users-password-change = Change password
settings-users-password-changing = Changing
settings-users-password-wrong = That isn’t your current password
settings-users-password-mismatch = The passwords don’t match
settings-users-password-too-short = This password is too short
settings-users-password-too-similar = This is too similar to your current password
settings-users-password-dictionary-word = This is based on a dictionary word. Try something less common.
settings-users-password-too-simple = This is too simple. Make it longer or mix in more kinds of characters.
settings-users-password-contains-name = This contains your name. Try something others couldn’t guess.
settings-users-password-rejected = This password wasn’t accepted. Try a different one.
settings-users-password-minimum = { $count ->
    [one] Use at least { $count } character
   *[other] Use at least { $count } characters
}
settings-users-password-weak = Weak. Longer passwords with a mix of words are harder to guess.
settings-users-password-fair = Fair. Adding a few more characters makes it stronger.
settings-users-password-strong = Strong
settings-users-fingerprints = Fingerprints
settings-users-fingerprint-add = Add a fingerprint
settings-users-fingerprint-add-description = Sign in and unlock without typing your password
settings-users-fingerprint-choose = Choose which finger to add.
settings-users-finger = Finger
# Button, verb: begin scanning the finger
settings-users-fingerprint-start = Start
settings-users-fingerprint-another = Choose another finger
# Screen-reader label; $finger is a finger name, like Right index finger
settings-users-fingerprint-remove = Remove { $finger }
settings-users-fingerprint-remove-title = Remove this fingerprint?
# $finger is a finger name as used inside a sentence, like "right index finger"
settings-users-fingerprint-remove-description = You won’t be able to use your { $finger } to sign in anymore.
# Section of security keys and smart cards that sign in
settings-users-keys = Security keys and smart cards
settings-users-keys-key = Security key
settings-users-keys-card = Smart card
settings-users-keys-add-card = Add a smart card
settings-users-keys-remove-key = Remove security key
settings-users-keys-remove-card = Remove smart card
# Switch beside each security key, off at first
settings-users-keys-lock = Lock when this key is taken out
settings-users-keys-remove-key-title = Remove this security key?
settings-users-keys-remove-card-title = Remove this smart card?
# Shown when removing a key or card while password sign-in is off
settings-users-keys-remove-last = If it’s the last way you sign in besides your password, password sign-in turns back on.
settings-users-keys-insert-card = Insert your smart card into the reader.
settings-users-keys-card-pin = Enter your card’s PIN.
settings-users-keys-card-added = Your smart card can now sign in and unlock. Taking it out locks the screen.
# Switch that turns signing in with the password on and off
settings-users-keys-password = Sign in with your password
settings-users-keys-password-needs-another = Add a security key, smart card or fingerprint to turn this off
settings-users-keys-password-off-title = Stop signing in with your password?
settings-users-keys-password-off-description = You’ll sign in and unlock with your security key, smart card or fingerprint. If you lose them, enter your recovery key at the login screen to turn the password back on.
settings-users-keys-password-off = Turn off

## Login screen

settings-login-unavailable = The login screen can’t be changed on this computer.
settings-login-wallpaper = Wallpaper
settings-login-wallpaper-label = Login screen wallpaper
settings-login-wallpaper-shared-description = Everyone sees the same picture before they sign in
settings-login-wallpaper-own-description = Everyone sees their own wallpaper when they choose their account
# Choice: each person sees their own wallpaper
settings-login-wallpaper-own = Their own
settings-login-wallpaper-shared = Same for everyone
settings-login-picture = Picture
settings-login-picture-description = Shown behind the login screen
# Button, verb
settings-login-picture-change = Change
settings-login-people = People
settings-login-show-people = Show people on the login screen
settings-login-show-people-on = Choose an account from a list to sign in
settings-login-show-people-off = Everyone types their username to sign in
settings-login-person-hidden = Types their username to sign in
# Screen-reader label of a switch; $name is a person's name
settings-login-show-person = Show { $name }
settings-login-signing-in = Signing in
settings-login-session = Default session
settings-login-session-description = Used unless someone picks another
settings-login-session-automatic = Automatic
settings-login-automatic = Automatic login
settings-login-automatic-description = Signs in without a password at startup
# Automatic login is turned off
settings-login-automatic-off = Off
# $name is the person who would be signed in
settings-login-automatic-title = Sign { $name } in automatically?
settings-login-automatic-warning = Anyone who can switch this computer on will reach { $name }’s desktop and files without a password. Saved passwords and keys stay locked until the password is typed. The lock screen still asks for it after sleep, but restarting gets past it.
settings-login-automatic-confirm = Sign in automatically

## Updates

settings-updates-checking = Looking for updates
settings-updates-downloading = Downloading updates
settings-updates-rolling-back = Getting the earlier version ready
settings-updates-switching-nvidia = Downloading NVIDIA’s driver
settings-updates-switching-standard = Downloading Luft without NVIDIA’s driver
settings-updates-up-to-date = Your system is up to date
settings-updates-version = Version { $version }
settings-updates-version-new = A new version
# A nightly build of a version that isn't out yet, like "1.2 Nightly 21": $release is the version it leads to, $number counts the nightly builds toward it
settings-version-nightly = { $release } Nightly { $number }
settings-updates-returning = Ready to go back to version { $version }
settings-updates-returning-unversioned = Ready to go back to the earlier version
settings-updates-nvidia-ready = NVIDIA’s driver is ready
settings-updates-standard-ready = Luft without NVIDIA’s driver is ready
settings-updates-version-available = Version { $version } is available
settings-updates-version-available-new = A new version is available
settings-updates-version-staged = Version { $version } is ready to install
settings-updates-version-staged-new = A new version is ready to install
# $when is a relative time, like 5 minutes ago
settings-updates-last-checked = Last checked { $when }
settings-updates-never-checked = Not checked yet
settings-updates-stop = Stop
settings-updates-check = Check now
settings-updates-checking-button = Checking
settings-updates-app-updates = App updates
settings-updates-apps-count = { $count ->
    [0] Managed in Schelf
    [one] { $count } app has an update in Schelf
   *[other] { $count } apps have updates in Schelf
}
settings-updates-automatic = Automatic updates
settings-updates-look = Look for updates
settings-updates-look-description = Even when Settings is closed
settings-updates-schedule-daily = Every day
settings-updates-schedule-weekly = Every week
settings-updates-schedule-never = Only when I check
settings-updates-background = Download in the background
settings-updates-background-label = Download updates in the background
settings-updates-background-description = Updates are ready to install the next time you restart
settings-updates-firmware = Firmware
settings-updates-firmware-description = Updates for the software built into your hardware
settings-updates-firmware-restart = Finishes when you restart
settings-updates-firmware-installing = Installing
# Button, verb
settings-updates-firmware-update = Update
settings-updates-firmware-failed = The firmware couldn’t be updated
# Button, verb
settings-updates-download = Download
# $when is a relative time, like 3 days ago
settings-updates-released = Released { $when }
settings-updates-changes = Changes to { $areas }
settings-updates-improvements = Fixes and improvements across the system
# $size is a download size, like 1.2 GB
settings-updates-download-size = { $size } to download
settings-updates-replaces = Replaces version { $version }, which is waiting to install
settings-updates-replaces-new = Replaces a new version, which is waiting to install
settings-updates-returning-description = The version you had before. Your files and settings stay as they are.
# Button; $version is the installed version
settings-updates-stay = Stay on { $version }
settings-updates-stay-unversioned = Stay on this version
settings-updates-restart = Restart
settings-updates-restart-to-install = Restart to install
settings-updates-see-new = See what’s new
# Button
settings-updates-go-back-title = Go back to the previous version
settings-updates-previous = Version { $version }. Your files and settings stay as they are.
settings-updates-previous-unversioned = Your files and settings stay as they are.
# Button
settings-updates-go-back = Go back
settings-updates-notes-title = What’s new in version { $version }
settings-updates-notes-title-new = What’s new in the new version
settings-updates-variant-nvidia = Use NVIDIA’s driver
settings-updates-variant-standard = Remove NVIDIA’s driver
settings-updates-variant-nvidia-reason = Full speed from your NVIDIA graphics
settings-updates-variant-standard-reason = Smaller, as this computer has no NVIDIA graphics
# Button, verb
settings-updates-switch = Switch

settings-updates-channel = Release channel
settings-updates-channel-stable = Stable
settings-updates-channel-nightly = Nightly
settings-updates-channel-stable-description = Tested builds, fewer changes.
settings-updates-channel-nightly-description = A new build every day, less tested.
settings-updates-channel-stable-none = A new build every day. There’s no stable version yet.
settings-updates-channel-stable-unknown = Couldn’t check whether a stable version is out. Try again when you’re online.
settings-updates-channel-waiting-stable = Gets nightly updates until the next stable release, then moves to stable.
settings-updates-channel-waiting-nightly = Moves to nightly once a nightly build is as new as this one.
settings-updates-moving-stable = Moving to the stable version
settings-updates-moving-nightly = Moving to the nightly builds
settings-updates-nightly-confirm-title = Switch to nightly builds?
settings-updates-nightly-confirm-body = Nightly builds come out every day and get less testing, so you’ll see new things sooner and more things broken. You can switch back at any time.
settings-updates-nightly-confirm = Switch to nightly
settings-updates-stable-confirm-title = Switch to stable?
settings-updates-stable-confirm-body = Stable versions are tested and change less often. This computer keeps getting nightly updates until a stable version catches up with its build. You can switch back at any time.
settings-updates-stable-confirm = Switch to stable
settings-updates-stay-nightly-title = Stay on nightly?
settings-updates-stay-nightly-body = This computer won’t move to stable and keeps getting a new build every day.
settings-updates-stay-nightly = Stay on nightly
settings-updates-stay-stable-title = Stay on stable?
settings-updates-stay-stable-body = This computer won’t move to the nightly builds and keeps getting stable updates.
settings-updates-stay-stable = Stay on stable
settings-updates-done = Done

## About

settings-about-report = Report a problem
settings-about-report-description = Opens Luft’s issue tracker with your version filled in.

settings-about-device-name = Device name
# Button, verb
settings-about-rename = Rename
settings-about-rename-title = Rename this device
settings-about-rename-description = Other devices nearby see this name.
settings-about-cancel = Cancel
settings-about-hardware = Hardware
settings-about-processor = Processor
settings-about-graphics = Graphics
# Shown when there are several graphics adapters
settings-about-graphics-numbered = Graphics { $number }
settings-about-memory = Memory
settings-about-storage = Storage
# $free and $total are sizes, like 120 GB
settings-about-storage-free = { $free } free of { $total }
settings-about-manage-drives = Manage drives
settings-about-mount-internal = Mount internal drives when you sign in
# $size is a size, like 120 GB
settings-about-old-system = Kept when Luft replaced it · { $size }
settings-about-earlier-luft = Left on the drive Luft moved from · { $size }
settings-about-other-system = Remove it to give its { $size } to Luft
# Button, verb
settings-about-remove = Remove
settings-about-software = Software
# The operating system
settings-about-system = System
# $system is Luft's name and $version its version, like "Luft Alizé" and "1.2 Nightly 21"
settings-about-version = { $system } { $version }
# $date is the day the installed version was built, like "27 October"
settings-about-built = Built { $date }
settings-about-desktop = Desktop
settings-about-kernel = Kernel
settings-about-hostname = Hostname
settings-about-problems = Recent problems
settings-about-problem-gpu = The graphics driver stopped responding
# $when is a date and time
settings-about-problem-summary = { $when } · The computer restarted itself
# $when is a date and time
settings-about-problem-graceful = { $when }. Apps were asked to save their work before the computer restarted.
settings-about-problem-forced = { $when }. Some apps didn’t close in time and were stopped before the computer restarted.
settings-about-problem-emergency = { $when }. The computer had to restart without waiting for apps.
settings-about-problem-help = What can help
settings-about-problem-what = What happened
settings-about-problem-log = Luft keeps the full log of that session, in case you report the problem to NVIDIA.
settings-about-problem-firmware = Restart into firmware settings
settings-about-done = Done

## Managed by an organization

# Opens the list of the settings the computer's organization decided; $organization is its name
settings-about-managed = Managed by { $organization }
settings-about-managed-unnamed = Managed by your organization
settings-about-managed-title = What { $organization } decides
settings-about-managed-title-unnamed = What your organization decides
settings-about-managed-nothing = Your organization doesn’t decide any settings on this computer.
settings-managed-lock-on = The screen locks when it turns off
settings-managed-lock-off = The screen doesn’t lock when it turns off
# $duration is how long, such as "5 minutes"
settings-managed-screen-off = The screen turns off after { $duration } without use
settings-managed-screen-stays-on = The screen stays on
settings-managed-lock-after = The screen locks { $duration } after it turns off
settings-managed-lock-at-once = The screen locks as soon as it turns off
settings-managed-updates-daily = Luft looks for updates every day
settings-managed-updates-weekly = Luft looks for updates every week
settings-managed-updates-never = Luft doesn’t look for updates by itself
settings-managed-download-on = Updates download in the background
settings-managed-download-off = Updates don’t download in the background
settings-managed-channel-stable = Luft gets stable versions
settings-managed-channel-nightly = Luft gets nightly versions
settings-managed-system-packages = System packages can’t be added
settings-managed-package-sources = Software sources can’t be added
# $sources lists where apps can come from, such as "Flathub or schelf.store"
settings-managed-app-sources = Apps can only come from { $sources }
settings-managed-no-apps = No apps can be installed
settings-managed-developer-on = Developer tools stays on
settings-managed-developer-off = Developer tools stays off
settings-managed-unreviewed-extensions = Extensions nobody reviewed don’t run
settings-managed-encryption = Luft’s disk has to be encrypted
settings-managed-home-networks = Every network counts as public
settings-managed-public-access = Nothing on this computer can be reached from public networks
settings-managed-open-ports = No ports can be opened for services
settings-managed-accounts = Accounts can’t be added, removed or made administrators
settings-managed-automatic-sign-in = Nobody signs in automatically
settings-managed-remote-login-off = Remote login stays off
settings-managed-remote-login-keys = Remote login only takes keys, not passwords
settings-managed-nearby-no-one = Nobody nearby can send to this computer
settings-managed-nearby-your-devices = Only your own devices can send to this computer
settings-managed-nearby-everyone = Everyone nearby can send to this computer
settings-managed-crash-reports-always = Crash reports are always sent
settings-managed-crash-reports-never = Crash reports are never sent
# $ways lists how people sign in, such as "a security key or a smart card"
settings-managed-sign-in-ways = People sign in with { $ways }
settings-managed-password-stays = Nobody can turn off their password
settings-managed-security-keys = Only security keys the organization chose can be added
settings-managed-card-issuers = Only the organization’s smart cards can be added
settings-managed-taken-out-lock = Taking out a smart card locks the computer
settings-managed-taken-out-sign-out = Taking out a smart card signs out
# $ways lists how administrators confirm it's them, such as "a security key or a smart card"
settings-managed-administrators = Administrators confirm it’s them with { $ways }
settings-managed-way-security-key = a security key
settings-managed-way-smart-card = a smart card
settings-managed-way-fingerprint = a fingerprint
settings-managed-way-password = a password
settings-managed-usb-off = USB protection is off
settings-managed-usb-while-locked = USB devices wait while the computer is locked
settings-managed-usb-no-drives = USB drives can’t be used
settings-managed-usb-known-only = Only USB devices someone trusted can be used
settings-managed-usb-read-only = USB drives can be read but not changed
settings-managed-erase-everyone = Anyone at the computer can erase everything
settings-managed-erase-no-one = Nobody can erase everything
settings-managed-camera = Cameras are turned off
settings-managed-microphone = Microphones are turned off
settings-managed-bluetooth = Bluetooth is turned off
settings-managed-screenshots = Screenshots are turned off
settings-managed-recording = Screen recording and sharing are turned off
# $count is how many Wi-Fi networks and other connections the organization set up
settings-managed-networks = { $count ->
    [one] One network is set up for everyone
   *[other] { $count } networks are set up for everyone
}
# $count is how many certificate authorities every program trusts
settings-managed-certificates = { $count ->
    [one] Programs trust one certificate authority of the organization
   *[other] Programs trust { $count } certificate authorities of the organization
}
# $count is how many printers the organization added
settings-managed-printers = { $count ->
    [one] One printer is added for everyone
   *[other] { $count } printers are added for everyone
}
settings-managed-wallpaper = Everyone gets the same wallpaper
# $zone is a time zone, such as "Europe/Tirane"
settings-managed-time-zone = The time zone is { $zone }
# $language is a language, such as "Shqip"
settings-managed-language = Luft speaks { $language }
# $count is how many pages of Settings are hidden
settings-managed-hidden-settings = { $count ->
    [one] One page of Settings is hidden
   *[other] { $count } pages of Settings are hidden
}
# $count is how many apps are hidden
settings-managed-hidden-apps = { $count ->
    [one] One app is hidden
   *[other] { $count } apps are hidden
}
# $count is how many apps nobody but administrators can open
settings-managed-blocked-apps = { $count ->
    [one] One app only opens for administrators
   *[other] { $count } apps only open for administrators
}
# $count is how many apps every account gets
settings-managed-installed-apps = { $count ->
    [one] One app is added for everyone
   *[other] { $count } apps are added for everyone
}
# $account is the name of the account the kiosk signs in to
settings-managed-kiosk-app = { $account } signs in by itself and shows one app full screen
# $account is the name of the account the kiosk signs in to, $site a web address
settings-managed-kiosk-site = { $account } signs in by itself and shows only { $site }
# $duration is how long nobody touched the kiosk, such as "5 minutes"
settings-managed-kiosk-reset-after = The kiosk starts over after { $duration } without use
# $time is a time of day, such as "03:00"
settings-managed-kiosk-reset-at = The kiosk starts over every day at { $time }
# $count is how many accounts can only open the apps the organization chose
settings-managed-one-app = { $count ->
    [one] One account opens only the apps the organization chose
   *[other] { $count } accounts open only the apps the organization chose
}
settings-managed-one-app-documents = Apps on those accounts open and save files only in Documents
settings-managed-one-app-files-off = Apps on those accounts can’t open or save files

## Language & Region

settings-region-language = Language
settings-region-language-description = The desktop and Luft’s apps switch right away
settings-region-language-next-sign-in = Apps that are already open switch after they restart, the login screen after you sign out
# Choice in the Formats list that follows the chosen language
settings-region-formats-language = Same as the language
settings-region-formats = Formats
settings-region-formats-description = Dates, times, numbers and measurements
settings-region-formats-next-sign-in = { $sample }, from the next sign-in

## Accounts panel

settings-accounts-unavailable = Accounts aren’t available
    .description = The accounts service isn’t installed on this computer
settings-accounts-refused = Accounts didn’t recognise Settings
    .description = Close Settings and open it again
settings-accounts-failed = Accounts couldn’t be loaded
settings-accounts-online = Online accounts
    .description = Each account becomes a folder in Cloud, and files download when you open them.
settings-accounts-add-description = iCloud Drive, OneDrive, Dropbox, Nextcloud or WebDAV

## Accounts: an account's row

settings-accounts-sign-in-again-needed = Sign in again to keep using it
settings-accounts-paused-metered = Syncing paused on a metered connection
settings-accounts-paused-battery = Syncing paused while the battery is low
settings-accounts-connecting = Connecting
settings-accounts-offline = Offline
settings-accounts-offline-kept = Offline, kept files are still here
settings-accounts-not-connected = Not connected
settings-accounts-syncing = { $count ->
        [one] Syncing { $count } change
       *[other] Syncing { $count } changes
    }
settings-accounts-name = Name
settings-accounts-folder = Folder
settings-accounts-server = Server
settings-accounts-storage = Storage
# $used and $total are sizes, like "2 GB"
settings-accounts-storage-used = { $used } of { $total } used
settings-accounts-on-device = On this device
settings-accounts-kept = { $count ->
        [one] { $count } item kept, the rest downloads when opened
       *[other] { $count } items kept, the rest downloads when opened
    }
settings-accounts-on-demand = Files download when you open them
# Button
settings-accounts-sign-in-again = Sign in again
# Button that cancels removing an account
settings-accounts-keep = Keep
settings-accounts-unsynced-title = Remove anyway?
# $name is the account's name
settings-accounts-unsynced-description = Files kept on this computer may not have reached { $name } yet. Removing the account now deletes them from this computer.
settings-accounts-unsynced-remove = Remove anyway
# Button
settings-accounts-remove = Remove
# Button that confirms removing an account
settings-accounts-remove-confirm = Remove from this computer
settings-accounts-removing = Removing
# $provider is the service's name, like "OneDrive"
settings-accounts-remove-note = Your files stay in { $provider }. Changes made here are sent up first.

## Accounts: providers

settings-accounts-provider-icloud = Your Apple Account, confirmed with a code from your iPhone, iPad or Mac
settings-accounts-provider-onedrive = A personal, work or school Microsoft account, in your browser
settings-accounts-provider-dropbox = A Dropbox account, in your browser
settings-accounts-provider-nextcloud = Your own or your organization’s server
settings-accounts-provider-webdav = Any server that speaks WebDAV

## Accounts: signing in

# Dialog title; $account is the account's name
settings-accounts-sign-in-again-title = Sign in to { $account } again
# $provider is Microsoft or Dropbox
settings-accounts-browser = Your browser opens so you can sign in with { $provider }. Luft never sees your password.
# $user is the account's email address
settings-accounts-password-for = Enter the password for { $user }.
settings-accounts-apple-account = Apple Account
settings-accounts-password = Password
settings-accounts-app-password = App password
settings-accounts-user = User name
settings-accounts-apple-note = Use your Apple Account password; app-specific passwords don’t work here. Apple then shows a code on your iPhone, iPad or Mac.
settings-accounts-nextcloud-browser = Your browser opens so you can sign in to your server and allow Luft in.
settings-accounts-use-app-password = Use an app password instead
settings-accounts-error-server = Enter the server address
settings-accounts-error-apple-account = Enter your Apple Account email
settings-accounts-error-user = Enter the user name
settings-accounts-error-password = Enter the password
# Button
settings-accounts-cancel = Cancel
# Button
settings-accounts-back = Back
# Button
settings-accounts-continue-in-browser = Continue in browser
# Button
settings-accounts-sign-in = Sign in
# Button
settings-accounts-try-again = Try again
# Button
settings-accounts-continue = Continue
# $provider is the service's name, like "iCloud Drive"
settings-accounts-working = Talking to { $provider }
# $provider is the service's name, like "OneDrive"
settings-accounts-finish-in-browser = Finish signing in with { $provider } in your browser. Luft never sees your password.
settings-accounts-no-browser = No browser opened. Copy the link and open it in a browser.
settings-accounts-open-again = Open the page again
settings-accounts-copy-link = Copy the link
settings-accounts-copied = Copied
settings-accounts-code = Verification code
    .placeholder = 6-digit code
settings-accounts-text-me = Text me a code instead
settings-accounts-choose-phone = Which number should Apple text the code to?
    .description = Send a text message
settings-accounts-approve = Your Apple Account uses Advanced Data Protection. Approve the request on your iPhone, iPad or Mac to let this computer open iCloud Drive.

## Apps

settings-apps-defaults = Default apps
settings-apps-defaults-description = Used when you open links, files, and folders
settings-apps-browser = Web browser
settings-apps-email = Email
settings-apps-calendar = Calendar
settings-apps-music = Music
settings-apps-videos = Videos
settings-apps-photos = Photos
settings-apps-text-editor = Text editor
settings-apps-files = Files
settings-apps-archives = Archives
# Placeholder of the app list when no default app is chosen
settings-apps-choose = Choose
settings-apps-startup = Startup
settings-apps-startup-description = These apps open when you sign in
# Screen-reader label of a switch; $app is an app name
settings-apps-startup-app = Open { $app } when you sign in
settings-apps-startup-remove = Remove { $app } from startup
settings-apps-startup-add = Add app
settings-apps-startup-add-title = Add a startup app
settings-apps-reopen = Reopen apps when I sign in
settings-apps-reopen-description = Apps open again where you left them after you sign out or turn off the computer
settings-apps-search = Search apps
settings-apps-no-match = No apps match your search
settings-apps-cancel = Cancel
settings-apps-permissions = Permissions
settings-apps-location = Location
settings-apps-camera = Camera
settings-apps-clipboard = Clipboard in the background
settings-apps-full-access = Full access
settings-apps-full-access-hint = It runs outside its sandbox, with everything a program you start yourself can do. Removing it takes effect the next time it opens.
# Button, verb
settings-apps-full-access-remove = Remove
# Screen reader label of the remove button; $app is an app name
settings-apps-full-access-remove-app = Remove full access from { $app }
settings-apps-passwords = Saved passwords
# Button, verb
settings-apps-passwords-forget = Forget
# Screen reader label of the forget button; $app is an app name
settings-apps-passwords-forget-app = Let { $app } ask again
# $allowed and $total are numbers of apps, or of saved passwords
settings-apps-permissions-allowed = { $allowed } of { $total } allowed
settings-apps-permissions-description = Apps in a sandbox get their own files and only what you allow here.
settings-apps-sandbox-only = Nothing beyond its sandbox
settings-apps-folders = Folders
settings-apps-folders-hint = It can read and change everything in these folders, from the next time it opens.
# $count is a number of folders an app may use
settings-apps-folders-count = { $count ->
    [one] { $count } folder
   *[other] { $count } folders
}
settings-apps-folder-add = Add folder
# Button, verb
settings-apps-folder-remove = Remove
# Screen reader label of the remove button; $folder is a folder path
settings-apps-folder-remove-app = Stop sharing { $folder }
settings-apps-usb = USB devices
settings-apps-usb-hint = Such as security keys, phones and microcontrollers
settings-apps-serial = Serial devices
settings-apps-serial-hint = Such as 3D printers and boards connected over USB
# Shown under a folder an app may only read
settings-apps-folder-read-only = Read only
settings-apps-drives = Drives
settings-apps-drives-hint = It can use everything on these drives, from the next time it opens.
# $count is a number of drives an app may use
settings-apps-drives-count = { $count ->
    [one] { $count } drive
   *[other] { $count } drives
}
settings-apps-drive-give = Give a drive
# Title of the dialog that lists drives; $app is an app name
settings-apps-drive-give-title = Give { $app } a drive
settings-apps-drive-read-only = Only let it read
settings-apps-drive-none = No other drives are plugged in
# A drive without a name; $size is its size, such as 500 GB
settings-apps-drive-unnamed = { $size } drive
# Shown under a drive an app was given that isn't plugged in
settings-apps-drive-unplugged = Not plugged in
# Screen reader label of the remove button; $drive is a drive's name
settings-apps-drive-remove-app = Stop sharing { $drive }
settings-apps-microphone = Microphone
settings-apps-microphone-hint = It can record sound, from the microphone and from what this computer plays. Applies right away.
settings-apps-camera-hint = It can use the cameras of this computer. Some apps only find them the next time they open.
settings-apps-downloads = Downloads folder
settings-apps-downloads-hint = It can save files to your Downloads folder and open the ones there, from the next time it opens.
settings-apps-internet = Internet
settings-apps-internet-hint = It can go online, from the next time it opens.
settings-apps-x11 = Older way of showing windows (X11)
settings-apps-x11-hint = For apps that don’t open without it. Apps using it can see what you type in other apps that use it too.
# Under the name of a D-Bus service an app may call
settings-apps-service-hint = A service on your desktop it can talk to
# Button, verb
settings-apps-service-remove = Remove
# Screen reader label of the remove button; $service is a D-Bus service name
settings-apps-service-remove-app = Stop letting it talk to { $service }
# $count is a number of desktop services an app may call
settings-apps-services-count = { $count ->
    [one] { $count } service
   *[other] { $count } services
}
settings-apps-full-access-off = It runs in a sandbox. Full access takes the sandbox away.
# Button that opens Schelf to confirm giving the app full access
settings-apps-full-access-give = Give full access

## Erasing the computer

settings-erase = Erase everything
settings-erase-description = For selling this computer or giving it away.
# Button, verb: opens the question whether to erase the computer
settings-erase-open = Erase
settings-erase-title = Erase everything?
settings-erase-explanation = Every account, file and app on this computer is removed for good. Luft stays installed and starts like new.
settings-erase-cancel = Cancel
# Button, verb: erases the computer after asking for an administrator's password
settings-erase-confirm = Erase
