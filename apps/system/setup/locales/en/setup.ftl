## Buttons used across steps

setup-continue = Continue
setup-back = Back
# Button that skips the current step
setup-not-now = Not now
setup-try-again = Try again
setup-restart-now = Restart now
setup-restart-later = Restart later
setup-done = Done
setup-restart-failed = Couldn’t restart
setup-shut-down-failed = Couldn’t shut down

## Install progress, shown at the bottom of every step while Luft copies

# Screen-reader label of the progress bar
setup-installing-label = Installing Luft

## Welcome step: language, keyboard and time zone

setup-region-title = Welcome to Luft
setup-region-language = Language
setup-region-keyboard = Keyboard
setup-region-time-zone = Time zone

## Who the computer is for

setup-owner-title = Who’s this computer for?
setup-owner-me = Me
setup-owner-someone-else = Someone else
setup-owner-later = They set it up when they first start it
# $organization is the organization's name, such as "Acme"
setup-owner-joins = Joins { $organization }
# Shown where Luft can't be installed for someone else, as only the owner can keep the recovery key
setup-owner-needs-key = Only they can keep its recovery key

## Joining an organization

# Button under the choice of who the computer is for
setup-organization-join = Join an organization…
setup-organization-code-title = Join an organization
setup-organization-code = Code
# $organization is the organization's name, such as "Acme"
setup-organization-title = This computer will join { $organization }
setup-organization-nothing = { $organization } doesn’t decide any settings yet.
setup-organization-unusable-title = This computer won’t join an organization
setup-organization-unusable-description = The file on the stick can’t be used, so Luft installs without it.
# $organization is the organization's name, such as "Acme"
setup-organization-decides = { $organization } decides these, and keeps them up to date.

## Where Luft goes

setup-destination-choose-title = Where should Luft go?
setup-destination-looking = Looking at your drives
# Button that leaves setup and starts the desktop from the USB stick, without installing anything
setup-destination-try-choice = Just try Luft
setup-destination-install = Install Luft
setup-destination-share = How much Luft gets
setup-destination-room = What Luft gets
setup-destination-beside = Next to Windows
setup-destination-whole = Whole drive
setup-destination-erases = Everything on it is erased
setup-destination-windows = Windows options…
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

## Why Windows can’t make room for Luft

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

## Confirming where Luft goes

# $drive is a drive name, like "Samsung SSD 980"
setup-confirm-erase-title = Erase { $drive }?
# $size is the size Windows keeps, like "200 GB"
setup-confirm-shrink-title = Shrink Windows to { $size }?
setup-confirm-meet-title = Install Luft next to Windows?
setup-confirm-meet-drive-title = Install Luft on { $drive }?
setup-confirm-free-title = Install Luft in the free space?
# $drive is a drive name, like "Samsung SSD 980". The drive has nothing on it
setup-confirm-empty-title = Install Luft on { $drive }?
setup-confirm-erase = Erase and install
# Button, verb
setup-confirm-install = Install
setup-confirm-erase-short = Everything on it is erased for good.
setup-confirm-early = Luft is still early, so expect things to change or break.

## Encryption

setup-account-recovery = Create a recovery key
setup-protect-usb-title = Save to a USB drive
setup-recovery-title = Your recovery key
setup-protect-plug-in = Plug in a USB drive
# $drive is the name of a USB drive
setup-protect-usb-short = Save to USB
setup-protect-usb-rest = Nothing else on it changes
setup-protect-print-short = Print
setup-protect-print-away = Keep the page away from this computer

## The moving box packed in Windows with Meet Luft, which opens with the code Meet Luft showed

# Label of the field the code is typed into
setup-box-code = Code from Meet Luft
# Button that opens the moving box with the typed code
setup-box-open = Unpack
# Button that leaves the moving box closed and carries on installing
setup-box-skip = Leave them behind
setup-box-ask = Unpack your Windows things?
# $size is a size like "4.2 GB"
setup-box-unpacked = { $size } from Windows, unpacked into your account

## Windows options

setup-windows-fast-startup = Turn off Fast Startup in Windows
setup-windows-clock = Keep the clock right in both
setup-windows-bluetooth = Bring your Bluetooth devices
setup-windows-bluetooth-description = { $count ->
    [one] { $count } device paired in Windows
   *[other] { $count } devices paired in Windows
}
setup-windows-title = Windows
setup-windows-fast-startup-why = Frees its drive when it shuts down

## Choosing a drive

# Screen-reader label of the list of drives
setup-drives-label = Drives
# A drive with no partitions
setup-drive-empty = Empty

## Custom space

setup-custom-open-disks = Open Disks
setup-custom-look-again = Look again

## Connecting to the internet

setup-network-title = Connect to the internet
setup-network-looking = Looking for networks
# Button that moves on without connecting
setup-network-skip = Skip
setup-network-failed = Couldn’t connect
setup-network-wrong-password = Wrong password
setup-network-password = Password
# Button, verb: joins the Wi-Fi network
setup-network-join = Join
setup-network-more = More networks…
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
setup-account-names = User and computer name
setup-account-recovery-why = For when you forget your password
setup-account-recovery-required = This computer needs one

## Installing

setup-finishing-failed-title = Luft couldn’t be installed
setup-finishing-try-again = Try again
setup-finishing-details = Details
setup-finishing-details-title = What went wrong
setup-finishing-use-stick = Use Luft from the stick
setup-finishing-keep-trying = Keep trying Luft
setup-finishing-installed-title = Luft is installed
setup-handover-restart = Restart to get it ready for its owner.
setup-finishing-installing-title = Installing Luft
setup-finishing-plug-in = Keep your computer plugged in until it’s done.
setup-stage-idle = Getting ready
setup-stage-preparing = Making room for Luft
setup-stage-copying = Copying Luft
setup-stage-waiting = Finishing up
setup-stage-configuring = Setting up your account
setup-stage-finished = Done
setup-early-report-short = Something looks off in Luft? Tell us at github.com/Lantharos/Luft/issues
setup-finishing-take-out = Take out the USB stick once Luft has started.
setup-failed-safe = Your computer still starts the way it did before.
setup-failed-erased = The drive is already erased, so try again before you restart.

## What kind of network the computer is on, asked on the first start

setup-network-type-home = Home
setup-network-type-public = Public
setup-network-type-ask = What kind of network is { $network }?
# The same question when the computer is connected by a cable, which has no name
setup-network-type-ask-cable = What kind of network is this?
setup-network-type-home-short = Your devices find each other
setup-network-type-public-short = Nobody else can reach you
setup-network-type-failed = The network couldn’t be changed

## Finishing Secure Boot at startup (adding Luft's key on shim's blue screen)
## The blue screen is always in English, so $option, $question and $prompt are its
## own words, which stay in English and in quotes.

# Read out by screen readers; $code is the eight-digit code
setup-enroll-code-label = Code { $code }
setup-enroll-missed = If the blue screen goes by, Luft starts anyway and you can try again.
setup-secure-boot-finish-title = Finish setting up Secure Boot
setup-secure-boot-get-code = Get a code
setup-enroll-photo = After the restart, a blue screen asks for this code. Take a photo of it.
setup-enroll-any-key = Press any key
setup-enroll-pick = Choose { $option }
setup-enroll-code = Type this code. Nothing shows
setup-secure-boot-why = Until then, Luft starts without its boot menu.
setup-secure-boot-no-code = Couldn’t get a code

## Signing in with a finger or a security key

setup-fingerprint-which = Which finger?
setup-fingerprint-no-reader = The fingerprint reader isn’t answering. You can add a fingerprint later in Settings.
setup-sign-in-title = Sign in without typing
setup-sign-in-finger = Add a fingerprint
setup-sign-in-key = Add a security key
setup-fingerprint-other = Another finger
setup-fingerprint-duplicate = The reader knows this finger already, maybe from Windows.
setup-fingerprint-add-another = Add another

## Done

setup-ready-title = You’re all set
setup-ready-start = Start using Luft
setup-ready-super = Everything starts here
setup-ready-restart-title = Restart once more
setup-ready-secure-boot-left = Finish Secure Boot any time in Settings, under Security.
setup-ready-failed = Setup couldn’t finish

## Installed for someone else: the last screen of whoever installed it

setup-handed-over-title = Ready for its owner
setup-handed-over-secure-boot = Secure Boot is on
# Button, verb: turns the computer off
setup-shut-down = Shut down
setup-handed-over-detail = They pick their language, account and password when they start it.
setup-handed-over-failed = Not ready for its owner yet

## The first screen its owner sees

setup-welcome-title = Welcome to your new computer
setup-welcome-line = A few questions, and it’s yours.
# $organization is the organization's name, such as "Acme"
setup-welcome-organization = This computer belongs to { $organization } and follows its policy.
setup-welcome-start = Get started
