## Sidebar

# Placeholder and screen-reader label of the search field at the top of the sidebar
settings-search = Search settings
# Shown in the sidebar when a search finds no settings
settings-search-empty = Nothing matches that.

## Page titles

settings-page-home = Home
# Keyboards, mice, touchpads, pens and printers
settings-page-devices = Devices
settings-page-privacy-security = Privacy and security

## Panel titles that depend on the hardware

# Sidebar and page title on computers without a battery
settings-power-title = Power

## Missing hardware

settings-bluetooth-missing = This computer has no Bluetooth adapter

## Shared pieces

# Screen-reader label of the back button on a page inside a panel. $page is the panel's title, like "Network".
settings-navigate-back = Back
settings-navigate-forward = Forward
# Last row of a shortened list; it opens the whole list
settings-more-show = { $count ->
        [one] Show { $count } more
       *[other] Show { $count } more
    }
# Button that closes a list or a group of settings opened from a row
settings-more-done = Done
# Button at the bottom of a page that opens its less used settings
settings-more = More
# Button beside a command or value that puts it on the clipboard
settings-copy = Copy
# Shown on the copy button for a moment after copying
settings-copied = Copied
# Screen-reader label of a copy button. $text is what gets copied.
settings-copy-label = Copy { $text }
# Last chip of a shortened list of values, like addresses; it opens the whole list
settings-chips-more = +{ $count }
# Screen-reader label of a time picker button. $label names the setting, like "From"; $time is the chosen time.
settings-time-picker = { $label }, { $time }
# Screen-reader label of the list of hours in a time picker
settings-time-picker-hour = Hour
# Screen-reader label of the list of minutes in a time picker
settings-time-picker-minute = Minute

settings-color-lightness = Lightness

## Home, the first page of Settings, with cards that show how things are right now

# Title of the displays card when several displays are connected
settings-home-displays = { $count ->
        [one] { $count } display
       *[other] { $count } displays
    }
# Network card, $quality is a word like "Excellent" or "Weak"
settings-home-signal = { $quality } signal
# Network card, $down and $up are rates like "2.1 Mb/s"
settings-home-rates = ↓ { $down }  ↑ { $up }
# Sound card, $volume is a percentage
settings-home-volume = Volume { $volume }
settings-home-muted = Muted
# Storage card, $free and $total are amounts like "612 GB"
settings-home-free = { $free } free
settings-home-total = of { $total }
# Updates card
settings-home-up-to-date = Up to date
settings-home-update-ready = Update ready
settings-home-never-checked = Never checked
# Privacy and security card
settings-home-protected = Protected
settings-home-could-be-safer = Could be safer
settings-home-encrypted = Drive encrypted
settings-home-not-encrypted = Drive not encrypted
# Wallpaper card, under the wallpaper's name
settings-home-dark = Dark appearance
settings-home-light = Light appearance
# Toggles under the cards
settings-home-do-not-disturb = Do not disturb

## Controls and messages

settings-change-failed = Couldn’t save this setting.
settings-schemas-unavailable = Some desktop settings aren’t available.
settings-accent-honey = Honey
settings-accent-coral = Coral
settings-accent-rose = Rose
settings-accent-iris = Iris
settings-accent-sky = Sky
settings-accent-sea = Sea
settings-accent-leaf = Leaf
settings-no-wallpapers = No wallpapers found.
settings-pinned = Pin to Start
settings-floating = Float when tiling
settings-accounts-empty = No online accounts
settings-network-unavailable = Network settings are unavailable.
settings-display-number = Display { $number }
settings-dim = Dim to
settings-audio-unavailable = Sound devices are unavailable.
settings-edge = Position
settings-updates-unavailable = System updates are unavailable.
settings-updates-failed = Couldn’t finish the update.
settings-restart = Restart this computer?
settings-restart-description = Save your work before restarting.
settings-firmware-confirm = Update { $name }?
settings-firmware-power = Keep the device connected to power until the update finishes.
settings-firmware-empty = No firmware updates available
settings-startup-empty = No apps start when you sign in.
settings-permissions-empty = No apps have requested these permissions.
settings-permissions-unavailable = App permissions are unavailable.
settings-allowed = Allowed
settings-denied = Blocked
settings-printers-unavailable = Printing is unavailable.
settings-scan = Scan again
settings-listen-port = Listen port
settings-firewall-unavailable = Firewall settings are unavailable.
settings-unavailable = Unavailable right now
settings-defaults-empty = No apps can open these file types yet
settings-test-typing = Try typing here
settings-clear-typing = Clear text
settings-pen-test = Try drawing here
settings-pen-clear = Clear drawing
settings-other-systems = Other operating systems
settings-no-systems = No other systems found
settings-protection-unavailable = Device security information is unavailable
settings-cancel-encryption = Cancel device encryption?
settings-passphrase-length = Use at least eight characters.
settings-finish-key = Save or print the key, or check your written copy first.
settings-key-back = Show the key again
