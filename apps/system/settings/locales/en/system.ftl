## Date and time

settings-datetime-automatic = Set the time automatically
settings-datetime-automatic-zone = Set the time zone automatically
settings-datetime-follow-location = Follow my location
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
settings-users-name = Name
settings-users-administrator = Administrator
settings-users-standard = Standard account
settings-users-kiosk = Kiosk, managed by your organization
settings-users-one-app = Only chosen apps, managed by your organization
settings-users-others = Other people on this computer
settings-users-name-title = Change your name
settings-users-name-title-open = Change your name…
settings-users-save = Save
settings-users-cancel = Cancel
settings-users-close = Close
settings-users-done = Done
settings-users-try-again = Try again
# Button, verb
settings-users-remove = Remove
settings-users-password-change-title = Change your password
settings-users-password-change-title-open = Change your password…
settings-users-password-set-title = Set a password
settings-users-password-set-title-open = Set a password…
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
settings-users-password-wait = { $seconds ->
    [one] Too many wrong passwords. Try again in { $seconds } second.
   *[other] Too many wrong passwords. Try again in { $seconds } seconds.
}
settings-users-password-mismatch = The passwords don’t match
settings-users-password-too-short = This password is too short
settings-users-password-too-similar = This is too similar to your current password
settings-users-password-dictionary-word = This is based on a dictionary word. Try something less common.
settings-users-password-too-simple = This is too simple. Make it longer or mix in more kinds of characters.
settings-users-password-contains-name = This contains your name. Try something others couldn’t guess.
settings-users-password-rejected = This password wasn’t accepted. Try a different one.
settings-users-sign-in = Signing in
settings-users-fingerprints = Fingerprints
settings-users-fingerprint-add = Add a fingerprint
settings-users-fingerprint-add-open = Add a fingerprint…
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
settings-users-keys-add-key-open = Add a security key…
settings-users-keys-add-card-open = Add a smart card…
settings-users-keys-remove-key = Remove security key
settings-users-keys-remove-card = Remove smart card
# Switch beside each security key, off at first
settings-users-keys-lock = Lock when this key is taken out
# Under a key added before the organization started checking which model each key is
settings-users-keys-standing-add-again = Add this key again so your organization can check it
settings-users-keys-standing-refused = Your organization doesn’t accept this key
# Button beside a key that must be added again before it signs in
settings-users-keys-add-again = Add again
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
settings-updates-building = Building your system packages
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
settings-updates-look = Look for updates
settings-updates-schedule-daily = Every day
settings-updates-schedule-weekly = Every week
settings-updates-schedule-never = Only when I check
settings-updates-background = Download in the background
settings-updates-background-description = Updates are ready to install the next time you restart
settings-updates-firmware = Firmware
settings-updates-firmware-restart = Finishes when you restart
settings-updates-firmware-installing = Installing
# Button, verb
settings-updates-firmware-update = Update
settings-updates-firmware-failed = The firmware couldn’t be updated
# Button, verb
settings-updates-download = Download
# $when is a relative time, like 3 days ago
settings-updates-released = Released { $when }
# $size is a download size, like 1.2 GB
settings-updates-download-size = { $size } to download
# Button; $version is the installed version
settings-updates-stay = Stay on { $version }
settings-updates-stay-unversioned = Stay on this version
settings-updates-restart = Restart
settings-updates-restart-to-install = Restart to install
settings-updates-see-new = See what’s new
# Button
settings-updates-go-back-title = Go back to the previous version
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
# Title of the dialog with this computer's less used settings
settings-system-more = More for this computer
# Part of the Update settings tile, beside the schedule and release channel
settings-system-firmware-count = { $count ->
        [one] { $count } firmware update
       *[other] { $count } firmware updates
    }
settings-about-report-description = Opens Luft’s issue tracker with your version filled in.

settings-about-device-name = Device name
# Button, verb
settings-about-rename = Rename
settings-about-rename-title = Rename this device
settings-about-rename-description = Other devices nearby see this name.
settings-about-cancel = Cancel
settings-about-processor = Processor
settings-about-graphics = Graphics
settings-about-memory = Memory
settings-about-storage = Storage
# $free and $total are sizes, like 120 GB
# After the free space of the drive, like "612 GB free of 1 TB"
settings-system-storage-of = free of { $total }
settings-about-manage-drives = Manage drives
settings-about-mount-internal = Mount internal drives when you sign in
# $size is a size, like 120 GB
settings-about-old-system = Kept when Luft replaced it · { $size }
# While its size is still being added up
settings-about-old-system-unmeasured = Kept when Luft replaced it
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
settings-about-join = Join an organization
settings-about-join-description = Type the code your organization gave you, or plug in its USB stick.
settings-about-join-code = Code
settings-about-join-continue = Continue
# $organization is the organization's name, such as "Acme"
settings-about-join-title = Join { $organization }?
settings-about-join-decides = { $organization } will decide these settings, and keep them up to date.
settings-about-join-nothing = { $organization } doesn’t decide any settings yet.
settings-about-join-confirm = Join
# Opens a file chooser for the file the organization signed to let this computer go
settings-about-leave = Leave { $organization }
# Title of the file chooser
settings-about-leave-choose = Choose the file { $organization } gave you to leave
# Name of the kind of file in the file chooser
settings-about-leave-files = Release files

## Language & Region

settings-region-language = Language
settings-region-language-description = The desktop and Luft’s apps switch right away
settings-region-language-next-sign-in = Apps that are already open switch after they restart, the login screen after you sign out
# Choice in the Formats list that follows the chosen language
settings-region-formats-language = Same as the language
settings-region-formats = Formats
settings-region-language-search = Search languages
settings-region-formats-search = Search regions
settings-region-no-match = Nothing matches
settings-region-formats-next-sign-in = { $sample }, from the next sign-in

## Accounts panel

settings-accounts-unavailable = Accounts aren’t available
    .description = The accounts service isn’t installed on this computer
settings-accounts-refused = Accounts didn’t recognise Settings
    .description = Close Settings and open it again
settings-accounts-failed = Accounts couldn’t be loaded
settings-accounts-online = Online accounts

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
# $provider is the service's name, like "Dropbox"
settings-accounts-remove-note = Your files stay in { $provider }. Changes made here are sent up first.
# For an account used only for calendars; $provider is the service's name, like "Google"
settings-accounts-remove-calendars-note = Your calendars stay in { $provider }.
# Above switches for what an account is used for
settings-accounts-use-for = Use for
settings-accounts-use-files = Files
settings-accounts-use-calendars = Calendars
# Dialog title when turning on iCloud calendars
settings-accounts-icloud-calendars = iCloud calendars
    .description = Apple lets calendars in only with an app-specific password. Make one at account.apple.com, under Sign-In and Security.
settings-accounts-app-specific-password = App-specific password for calendars
settings-accounts-error-app-specific-password = Enter the app-specific password

## Accounts: providers

settings-accounts-provider-icloud = Your Apple Account, confirmed with a code from your iPhone, iPad or Mac
settings-accounts-provider-dropbox = A Dropbox account, in your browser
settings-accounts-provider-nextcloud = Your own or your organization’s server
settings-accounts-provider-webdav = Any server that speaks WebDAV
settings-accounts-provider-google = Google Drive and Calendar, in your browser
settings-accounts-provider-caldav = Any calendar server, such as Fastmail or your own

## Accounts: signing in

# Dialog title; $account is the account's name
settings-accounts-sign-in-again-title = Sign in to { $account } again
# $provider is Google or Dropbox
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
# $provider is the service's name, like "Dropbox"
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

## Accounts: calendars

settings-calendars = Calendars
# The calendar kept on this computer
settings-calendars-personal = Personal
settings-calendars-on-this-computer = On this computer
settings-calendars-name = Name
settings-calendars-name-placeholder = From the calendar
settings-calendars-color = Color
settings-calendars-color-blue = Blue
settings-calendars-color-teal = Teal
settings-calendars-color-green = Green
settings-calendars-color-amber = Amber
settings-calendars-color-red = Red
settings-calendars-color-pink = Pink
settings-calendars-color-purple = Purple
settings-calendars-color-brown = Brown
# A color the calendar came with from its server
settings-calendars-color-own = Its own color
settings-calendars-show = Show its events
settings-calendars-new-open = New calendar…
settings-calendars-new = New calendar
settings-calendars-create = Create
settings-calendars-delete = Delete calendar
settings-calendars-delete-title = Delete { $name }?
settings-calendars-delete-description = All its events are deleted from this computer.
settings-calendars-subscribe = Subscribe to a calendar…
settings-calendars-subscription = Calendar subscription
    .description = Holidays, sports or anything else published as a calendar address
settings-calendars-address = Address
settings-calendars-error-address = Enter the calendar’s address
settings-calendars-problem-offline = The calendar’s server can’t be reached. Check your internet connection.
settings-calendars-problem-unavailable = The calendar’s server isn’t answering. Try again later.
settings-calendars-problem-sign-in = Sign in to this account again.
settings-calendars-problem-refused = The server doesn’t let Luft read this calendar.
settings-calendars-problem-gone = This calendar isn’t there anymore.
settings-calendars-problem-not-calendar = There’s no calendar at that address.
settings-calendars-problem-unprotected = Calendars can only be read from addresses that start with https://.
settings-calendars-problem-unreadable = Its events couldn’t be read.
settings-calendars-problem-failed = Something went wrong. Try again.
settings-calendars-subscribe-confirm = Subscribe
settings-calendars-unsubscribe = Unsubscribe

## Apps

settings-apps-defaults = Default apps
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
settings-apps-folder-title = Choose a folder for the app
