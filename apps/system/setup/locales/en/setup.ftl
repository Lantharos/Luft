## Buttons used across steps

setup-continue = Continue
setup-back = Back
setup-cancel = Cancel
setup-close = Close
# Button that skips the current step
setup-not-now = Not now
setup-try-again = Try again
# Button, verb: restarts the computer
setup-restart = Restart
setup-restart-now = Restart now
setup-restart-later = Restart later
# Button label while the account is being saved
setup-saving = Saving

## Install progress, shown at the bottom of every step while Luft copies

# Screen-reader label of the progress bar
setup-installing-label = Installing Luft
# $progress is a percentage, like "42%"
setup-installing-progress = Installing, { $progress }

## Choosing from a list (language, keyboard, time zone)

# Search field placeholder inside the list
setup-picker-search = Search
setup-picker-no-match = Nothing matches

## Welcome step: language, keyboard and time zone

setup-region-title = Welcome to Luft
setup-region-yours-title = Your language and region
setup-region-language = Language
setup-region-keyboard = Keyboard
setup-region-time-zone = Time zone
setup-region-intro-guessed-computer = We guessed these from your computer. Change anything that’s off.
# $guesses lists what was guessed and where from, built from the setup-region-guess-* messages and
# joined like "your keyboard from your computer and your time zone from your network"
setup-region-intro-guessed = We guessed { $guesses }. Change anything that’s off.
# $fields is a list of setup-region-field-* names, like "language and keyboard"
setup-region-guess-from-computer = your { $fields } from your computer
# $fields is a list of setup-region-field-* names, like "language and keyboard"
setup-region-guess-from-network = your { $fields } from your network
setup-region-field-language = language
setup-region-field-keyboard = keyboard
setup-region-field-time-zone = time zone

## Note that Luft is still early, shown after the welcome step

setup-early-title = Luft isn’t finished yet
setup-early-body = Luft is good enough for every day, but things will still change, break or be missing.
setup-early-reports = If something looks or feels wrong, tell us. Nothing is too small, not even an icon that’s off by a pixel.
setup-early-nightly = This is a nightly build, barely used before it reaches you.
# Shown instead of setup-early-nightly once a stable version is out
setup-early-nightly-stable = This is a nightly build, barely used before it reaches you. For fewer surprises, switch to the stable version later in Settings.
# github.com/Lantharos/Luft/issues stays as it is
setup-early-report = Report a problem at github.com/Lantharos/Luft/issues

## Who the computer is for

setup-owner-title = Who’s this computer for?
setup-owner-me = Me
setup-owner-me-description = Set it up for yourself now.
setup-owner-someone-else = Someone else
setup-owner-someone-else-description = Install Luft now. Its owner sets it up when they first start it.

## Joining an organization

# Button under the choice of who the computer is for
setup-organization-join = Join an organization…
setup-organization-code-title = Join an organization
setup-organization-code-description = Type the code your organization gave you.
setup-organization-code = Code
setup-organization-cancel = Cancel
# $organization is the organization's name, such as "Acme"
setup-organization-title = This computer will join { $organization }
setup-organization-description = { $organization } decides these settings, and keeps them up to date.
setup-organization-nothing = { $organization } doesn’t decide any settings yet.
setup-organization-unusable-title = This computer won’t join an organization
setup-organization-unusable-description = The file on the stick can’t be used, so Luft installs without it.

## Where Luft goes

setup-destination-choose-title = Where should Luft go?
setup-destination-choose-description = Nothing changes until you confirm.
setup-destination-alongside-title = Make room next to Windows
setup-destination-alongside-description = Windows gets smaller to make room. Its files stay as they are.
setup-destination-whole-title = Choose a drive
setup-destination-whole-description = Luft takes over the whole drive. Everything on it is erased.
setup-destination-custom-title = Choose the space for Luft
setup-destination-custom-description = Use Disks to arrange your drives your way.
setup-destination-meet-title = Next to Windows
setup-destination-meet-description = Meet Luft already made this room, so Windows stays just as it is.
# $drive is a drive name, like "Samsung SSD 980"
setup-destination-meet-drive-title = On { $drive }
setup-destination-meet-drive-description = Meet Luft already made this room on another drive.
setup-destination-looking = Looking at your drives

setup-destination-meet-choice = Alongside Windows
# $size is a size like "120 GB"
setup-destination-meet-choice-description = Use the { $size } Meet Luft made next to Windows.
# $drive is a drive name, like "Samsung SSD 980"
setup-destination-meet-drive-choice = On { $drive }
# $size is a size like "120 GB", and $drive a drive name
setup-destination-meet-drive-choice-description = Use the { $size } Meet Luft made on { $drive }.
# $windows is the Windows version, like "Windows 11"
setup-destination-alongside-choice = Alongside { $windows }
setup-destination-alongside-choice-description = Keep Windows and its files, and give Luft part of its drive.
setup-destination-whole-choice = Use a whole drive
setup-destination-whole-choice-description = Erase a drive and give all of it to Luft.
# Shown instead when Luft was started from a folder on the computer's only drive
setup-destination-whole-choice-started-here = Luft is starting from this computer’s drive. Start it from a USB stick to install on that drive.
# Button that leaves setup and starts the desktop from the USB stick, without installing anything
setup-destination-try-choice = Just try Luft
setup-destination-custom-choice = Custom
setup-destination-custom-choice-description = Arrange partitions yourself in Disks.

setup-destination-more-options = More options
setup-destination-starting = Starting
setup-destination-install = Install Luft

## Confirming where Luft goes

# $drive is a drive name, like "Samsung SSD 980"
setup-confirm-erase-title = Erase { $drive }?
# $size is the size Windows keeps, like "200 GB"
setup-confirm-shrink-title = Shrink Windows to { $size }?
setup-confirm-meet-title = Install Luft next to Windows?
setup-confirm-meet-drive-title = Install Luft on { $drive }?
setup-confirm-free-title = Install Luft in the free space?
setup-confirm-erase-description = Everything on this drive is erased for good, including other systems and files.
# $drive is a drive name, like "Samsung SSD 980". The drive has nothing on it
setup-confirm-empty-title = Install Luft on { $drive }?
setup-confirm-empty-description = This drive is empty, so nothing is lost. Luft starts copying right away.
setup-confirm-install-description = Luft starts copying right away.
setup-confirm-erase = Erase and install
# Button, verb
setup-confirm-install = Install

## Encryption

setup-account-length = Use at least 8 characters and fewer than 512 bytes.
setup-account-encrypted = Your password protects your account and encrypts your files.
setup-account-recovery = Create a recovery key
setup-account-recovery-warning = Without a key, forgetting your password can lock you out of your files. You can add one later in Settings.
setup-protect-keep-safe = Keep this recovery key somewhere safe, away from this computer.
# Read out by screen readers; $key is the recovery key
setup-protect-key-label = Recovery key { $key }
setup-protect-save-usb = Save to a USB drive…
setup-protect-print = Print…
setup-protect-write = Write it down…
setup-protect-usb-title = Save to a USB drive
setup-protect-usb-plug = Plug in a USB drive to save the key on. Nothing else on it changes.
# Button, verb: saves the recovery key on this USB drive
setup-protect-usb-save = Save
setup-protect-usb-done = Saved
# Button: closes the USB drive dialog once the key is saved
setup-protect-usb-close-saved = Done
# $drive is the name of a USB drive
setup-protect-usb-saved = The key is saved on { $drive }. You can take the drive out now.
setup-protect-printed = Sent to the printer. Keep the page somewhere safe.
setup-protect-written = Written down and checked. Keep the paper somewhere safe.
# Title of a dialog when printing the recovery key failed
setup-protect-print-failed = The key couldn’t be printed
# Button: closes the dialog saying printing failed
setup-protect-close = Close
# Button label while the computer becomes its owner's
setup-protect-claiming = Getting ready

## Making room next to Windows

# $drive is a drive name, like "Samsung SSD 980"
setup-alongside-hint = Drag to share { $drive } between Windows and Luft.
setup-windows-bitlocker = Windows keeps this drive locked with BitLocker, so Luft can’t make room on it. In Windows, turn off device encryption, or shrink the drive in Disk Management and choose the free space under Custom.
setup-windows-hibernated = Windows is asleep or was shut down with Fast Startup, so its drive can’t be changed safely. Start Windows, hold Shift while you choose Shut down, then start Luft again.
setup-windows-dirty = Windows’ drive needs a quick check first. Start Windows, restart it once, then start Luft again.
# $size is how much space to free, like "12 GB"
setup-windows-full = Windows needs almost all of its drive. Free up about { $size } in Windows, then start Luft again.

## Room made by Meet Luft

# $size is the size of the space for Luft, like "120 GB"
setup-meet-room-luft = Luft, { $size }
# $size is a size like "4.2 GB"
setup-meet-room-packed = The things you packed in Windows, { $size }, are unpacked into your new account.

## The moving box packed in Windows with Meet Luft, which opens with the code Meet Luft showed

setup-box-title = Unpack what you brought from Windows?
setup-box-description = Type the code Meet Luft showed you in Windows to unpack them into your new account.
# Label of the field the code is typed into
setup-box-code = Code from Meet Luft
# Button that opens the moving box with the typed code
setup-box-open = Unpack
# Button that leaves the moving box closed and carries on installing
setup-box-skip = Leave them behind

## Windows options

setup-windows-fast-startup = Turn off Fast Startup in Windows
setup-windows-fast-startup-description = Windows then shuts down fully, so its drive stays open and devices start fresh in Luft.
setup-windows-clock = Keep the clock right in both
setup-windows-bluetooth = Bring your Bluetooth devices
setup-windows-bluetooth-description = { $count ->
    [one] { $count } device paired in Windows
   *[other] { $count } devices paired in Windows
}

## Choosing a drive

# Screen-reader label of the list of drives
setup-drives-label = Drives
setup-drives-none = There’s no drive Luft can use. Connect one and look again.
# $systems is a list of systems installed on the drive, like "Windows 11 and Fedora Linux 45"
setup-drive-has-systems = Has { $systems }
# A drive with no partitions
setup-drive-empty = Empty
setup-drive-partitions = { $count ->
    [one] Has { $count } partition
   *[other] Has { $count } partitions
}

## Custom space

setup-custom-open-disks = Open Disks
setup-custom-looking = Looking
setup-custom-look-again = Look again
# Screen-reader label of the list of free spaces
setup-custom-free-label = Free space
# $size is a size like "120 GB"
setup-custom-free-space = { $size } of free space
# $drive is a drive name, like "Samsung SSD 980"
setup-custom-on-drive = On { $drive }
# $size is a size like "20 GB"
setup-custom-none = Make at least { $size } of free space in Disks, then look again.

## Connecting to the internet

setup-network-title = Connect to the internet
setup-network-intro = Optional. It lets Luft set your clock and time zone, and keeps you connected once Luft is installed.
# Shown instead of setup-network-intro when the computer's owner sets it up
setup-network-intro-owner = Optional. It lets Luft set the clock and fetch updates.
setup-network-unavailable = Networks aren’t available right now. You can connect later from Quick settings.
setup-network-looking = Looking for networks
setup-network-cable = Connected with a cable
setup-network-show-all = Show all networks
# Button that moves on without connecting
setup-network-skip = Skip
setup-network-failed = Couldn’t connect
setup-network-wrong-password = Wrong password
setup-network-connected = Connected
setup-network-connecting = Connecting
# A network this computer knows the password of
setup-network-saved = Saved
setup-network-password = Password
# Button, verb: joins the Wi-Fi network
setup-network-join = Join

## Account

setup-account-title = Who’s using this computer?
setup-account-full-name = Your name
# Example name shown in the empty name field. Use a well-known name that fits your language
setup-account-full-name-example = Ada Lovelace
setup-account-user-name = User name
setup-account-password = Password
setup-account-repeat = Type it again
setup-account-user-name-invalid = Use lowercase letters, numbers, - and _
# The name other computers on the network see, like "ada-laptop"
setup-account-computer-name = Computer name
setup-account-computer-name-invalid = Use lowercase letters, numbers and -, without a - at either end
setup-account-full-name-invalid = Leave out commas and colons
setup-account-mismatch = The passwords don’t match

## Installing

setup-finishing-failed-title = Luft couldn’t be installed
setup-finishing-failed-stick = Your computer still starts the way it did before. Try again, or keep using Luft from the USB stick.
# Shown when the drive was already erased when installing stopped
setup-finishing-failed-erased = What Luft replaces was already erased, so your computer may not start. Try again before you restart it.
setup-finishing-failed-trying = Your computer still starts the way it did before. Try again, or keep using Luft as it is now.
setup-finishing-try-again = Try again
setup-finishing-details = Details
setup-finishing-details-title = What went wrong
setup-finishing-use-stick = Use Luft from the stick
setup-finishing-keep-trying = Keep trying Luft
setup-finishing-installed-title = Luft is installed
setup-finishing-secure-boot-stick = After the restart, a blue screen asks for this code to finish setting up Secure Boot. Take out the USB stick once Luft has started.
setup-finishing-secure-boot = After the restart, a blue screen asks for this code to finish setting up Secure Boot.
setup-finishing-restart-started-stick = Restart to start using it. Take out the USB stick once Luft has started.
setup-finishing-restart = Restart to start using it.
# Shown with a code once Luft is installed for someone else
setup-handover-secure-boot-stick = After the restart, a blue screen asks for this code. Take out the USB stick once Luft has started.
setup-handover-secure-boot = After the restart, a blue screen asks for this code.
setup-handover-restart-stick = Restart to get it ready for its owner. Take out the USB stick once Luft has started.
setup-handover-restart = Restart to get it ready for its owner.
setup-finishing-installing-title = Installing Luft
setup-finishing-description = This takes a few minutes.
setup-finishing-plug-in = Keep your computer plugged in until it’s done.
setup-stage-idle = Getting ready
setup-stage-preparing = Making room for Luft
setup-stage-copying = Copying Luft
setup-stage-waiting = Finishing up
setup-stage-configuring = Setting up your account
setup-stage-finished = Done

## What kind of network the computer is on, asked on the first start

setup-network-type-title = What kind of network is this?
# $network is the name of the network, or a list of names when the computer joined several
setup-network-type-description = You’re connected to { $network }.
setup-network-type-home = Home
    .detail = At home or at work. Casting, games and sharing files just work
setup-network-type-public = Public
    .detail = In a café, hotel or airport. Nothing on the network can reach this computer

## Finishing Secure Boot at startup (adding Luft's key on shim's blue screen)
## The blue screen is always in English, so $option, $question and $prompt are its
## own words, which stay in English and in quotes.

setup-enroll-press-any-key = Press any key. It waits a minute.
setup-enroll-choose = Choose “{ $option }”
setup-enroll-confirm = At “{ $question }”, choose “{ $option }”
setup-enroll-type = At “{ $prompt }”, type the code and press Enter, then choose “{ $option }”
# Read out by screen readers; $code is the eight-digit code
setup-enroll-code-label = Code { $code }
setup-enroll-code-hint = Type all eight digits, without a space. Nothing shows while you type.
setup-enroll-missed = If the blue screen goes by, Luft starts anyway and you can try again.
setup-secure-boot-finish-title = Finish setting up Secure Boot
setup-secure-boot-pending = After the next restart, a blue screen asks for this code to finish setting up Secure Boot.
setup-secure-boot-not-set-up = Secure Boot isn’t set up for Luft yet, so Luft starts without its boot menu. Get a code, restart, and use the keyboard on the blue screen.
setup-secure-boot-getting = Getting your code
setup-secure-boot-get-code = Get a code

## Fingerprint

setup-fingerprint-title = Sign in with your finger
setup-fingerprint-description = Unlock Luft with a touch instead of your password.
setup-security-key-title = Sign in with your security key
setup-security-key-description = Unlock Luft with your key instead of your password.
setup-security-key-add = Add a security key…
setup-fingerprint-which = Which finger?
setup-fingerprint-another = Add another finger?
# Label of the finger dropdown (screen readers)
setup-fingerprint-finger = Finger
setup-fingerprint-no-reader = The fingerprint reader isn’t answering. You can add a fingerprint later in Settings.
setup-fingerprint-add = Add fingerprint
setup-fingerprint-choose-another = Choose another finger

## Done

setup-ready-title = You’re all set
setup-ready-secure-boot = Restart once more to finish setting up Secure Boot. A blue screen then asks for this code.
setup-ready-done = Your desktop is ready. Have fun with Luft.
setup-ready-start-title = Start
setup-ready-start-detail = Your apps, files and search, from the taskbar or the Super key.
setup-ready-schelf-title = Schelf
setup-ready-schelf-detail = Get more apps and keep them up to date.
setup-ready-settings-title = Settings
setup-ready-settings-detail = Wi-Fi, accounts, wallpaper and everything else.
setup-ready-settings-secure-boot = Finish setting up Secure Boot whenever you’re ready, under Security.
setup-ready-start = Start using Luft

## Installed for someone else: the last screen of whoever installed it

setup-handed-over-title = Ready for its owner
setup-handed-over-description = When they start it, they choose their language, account and password.
setup-handed-over-secure-boot = Secure Boot is on
# Button, verb: turns the computer off
setup-shut-down = Shut down

## The first screen its owner sees

setup-welcome-title = Welcome to your new computer
setup-welcome-line = A few questions, and it’s yours.
# $organization is the organization's name, such as "Acme"
setup-welcome-organization = This computer belongs to { $organization } and follows its policy.
setup-welcome-start = Get started

## Installing on Adler

setup-window-title = Install Luft
setup-done = Done
setup-network-more = More networks…
setup-owner-later = They set it up when they first start it
setup-destination-share = How much Luft gets
setup-destination-room = What Luft gets
setup-destination-beside = Next to Windows
setup-destination-whole = Whole drive
setup-destination-erases = Everything on it is erased
setup-destination-windows = Windows options…
setup-windows-title = Windows
setup-windows-fast-startup-why = Frees its drive when it shuts down
setup-confirm-erase-short = Everything on it is erased for good.
setup-confirm-early = Luft is still early, so expect things to change or break.
setup-early-report-short = Something looks off in Luft? Tell us at github.com/Lantharos/Luft/issues
setup-account-names = User and computer name
setup-account-recovery-why = For when you forget your password
setup-enroll-photo = After the restart, a blue screen asks for this code. Take a photo of it.
setup-enroll-any-key = Press any key
setup-enroll-pick = Choose { $option }
setup-enroll-code = Type this code. Nothing shows
setup-network-type-ask = What kind of network is { $network }?
setup-network-type-home-short = Your devices find each other
setup-network-type-public-short = Nobody else can reach you
setup-sign-in-title = Sign in without typing
setup-sign-in-finger = Add a fingerprint
setup-sign-in-key = Add a security key
setup-ready-super = Everything starts here
setup-handed-over-detail = They pick their language, account and password when they start it.
setup-restart-failed = Couldn’t restart
setup-shut-down-failed = Couldn’t shut down
# $organization is the organization's name, such as "Acme"
setup-owner-joins = Joins { $organization }
# Shown where Luft can't be installed for someone else, as only the owner can keep the recovery key
setup-owner-needs-key = Only they can keep its recovery key
setup-network-cable-short = Cable
setup-network-all = Networks
setup-network-turn-on = Turn on Wi-Fi
setup-network-turn-off = Turn off Wi-Fi
setup-network-none = Plug in a cable, or connect later
# The computer has a switch of its own that turns Wi-Fi off
setup-network-switch = Turn on Wi-Fi with your computer’s switch
# Opens a dialog that asks for the name of a network that hides it
setup-network-hidden-open = Hidden network…
setup-network-hidden = Hidden network
setup-network-name = Name
# $organization is the organization's name, such as "Acme"
setup-organization-decides = { $organization } decides these, and keeps them up to date.
setup-drive-parts = { $count ->
    [one] { $count } partition
   *[other] { $count } partitions
}
setup-destination-free = Free space
# $size is a size like "120 GB"
setup-destination-free-space = { $size } of free space
# The room Meet Luft made for Luft on a drive of its own
setup-destination-room-made = Meet Luft’s room
setup-destination-failed = Your drives couldn’t be read
setup-drives-none-short = Luft can’t use any drive here
setup-drive-running = Luft runs from it
setup-drive-read-only = Read only
setup-drive-too-small = Too small
setup-disks-failed = Disks couldn’t be opened
# Why Windows can't make room for Luft
setup-stuck-bitlocker = BitLocker keeps Windows’ drive locked
setup-stuck-hibernated = Windows is only asleep
setup-stuck-dirty = Windows has to check its drive
setup-stuck-full = Windows fills its drive
# Button that opens what to do about it
setup-stuck-help = What to do…
## The steps in the dialog behind that button, one after the other

setup-stuck-start-windows = Start Windows
setup-stuck-bitlocker-do = Turn off device encryption
setup-stuck-hibernated-do = Hold Shift and choose Shut down
setup-stuck-dirty-do = Restart it once
# $size is how much space to free, like "12 GB"
setup-stuck-full-do = Free up about { $size }
setup-stuck-start-luft = Start Luft again
setup-stuck-bitlocker-or = Or shrink the drive in Disk Management, and pick its free space.

## Unpacking, the account and its recovery key

setup-box-ask = Unpack your Windows things?
# $size is a size like "4.2 GB"
setup-box-unpacked = { $size } from Windows, unpacked into your account
setup-account-recovery-required = This computer needs one
setup-recovery-title = Your recovery key
setup-protect-plug-in = Plug in a USB drive
# $drive is the name of a USB drive
setup-protect-usb-short = Save to USB
setup-protect-usb-rest = Nothing else on it changes
setup-protect-print-short = Print
setup-protect-print-away = Keep the page away from this computer

## Once it’s installed, or wasn’t

setup-finishing-take-out = Take out the USB stick once Luft has started.
setup-failed-safe = Your computer still starts the way it did before.
setup-failed-erased = The drive is already erased, so try again before you restart.
setup-secure-boot-why = Until then, Luft starts without its boot menu.
setup-secure-boot-no-code = Couldn’t get a code
setup-network-type-failed = The network couldn’t be changed
setup-fingerprint-other = Another finger
setup-fingerprint-duplicate = The reader knows this finger already, maybe from Windows.
setup-fingerprint-add-another = Add another
setup-ready-restart-title = Restart once more
setup-ready-secure-boot-left = Finish Secure Boot any time in Settings, under Security.
setup-handed-over-failed = Not ready for its owner yet
setup-ready-failed = Setup couldn’t finish
