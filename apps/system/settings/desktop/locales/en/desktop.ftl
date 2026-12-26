# The app's name, used as its window title and when it shows up in notifications and the sound mixer
desktop-app-name = Settings

## Settings storage
desktop-gsettings-none-installed = No settings are installed
# $schema is a technical settings schema name, such as org.gnome.desktop.interface
desktop-gsettings-not-installed = { $schema } is not installed
desktop-gsettings-no-schema = Settings have no schema
desktop-gsettings-watcher-stopped = The settings watcher stopped
## Online accounts
desktop-accounts-not-web-address = That isn't a web address

## Bluetooth
desktop-bluetooth-code-mismatch = The code didn't match
desktop-bluetooth-pairing-canceled = Pairing was canceled
desktop-bluetooth-timed-out = The device took too long to respond
desktop-bluetooth-unreachable = Couldn't reach the device. Make sure it's on and nearby.
desktop-bluetooth-busy = Still working on the last request
desktop-bluetooth-failed = Something went wrong. Try again.
desktop-bluetooth-unknown-device = Unknown device
desktop-bluetooth-no-adapter = There is no Bluetooth adapter
# Shown when bringing over the Bluetooth devices paired in a Windows installation on the same computer fails
desktop-bluetooth-windows-import-failed = Windows' Bluetooth devices weren't brought over

## Keyboard and dictation
# Keyboards is the name of an app
desktop-keyboards-missing = Keyboards isn't installed
desktop-dictation-not-web-address = That isn't a web address

## Keyboard shortcuts
# Names of actions in the list of keyboard shortcuts. Each describes what pressing the shortcut does.
desktop-shortcut-toggle-message-tray = Show the notification list
desktop-shortcut-toggle-gust = Open Start
desktop-shortcut-toggle-quick-settings = Open the quick settings menu
desktop-shortcut-focus-active-notification = Focus the active notification
desktop-shortcut-clipboard-history = Show clipboard history
desktop-shortcut-emoji-picker = Insert emoji
# Verb: start speaking text instead of typing it
desktop-shortcut-dictate = Dictate
desktop-shortcut-snap-layouts = Show snap layouts for the focused window
# The board is the overview that shows all open windows side by side
desktop-shortcut-board-zoom-in = Zoom in on the board
desktop-shortcut-board-zoom-out = Zoom out of the board
desktop-shortcut-board-fit = Fit the whole board on the screen
desktop-shortcut-board-enter-window = Enter the focused window on the board
desktop-shortcut-switch-input-source = Switch to the next keyboard layout
desktop-shortcut-switch-input-source-backward = Switch to the previous keyboard layout
# Super+P: mirror, join, or use only one of the displays
desktop-shortcut-switch-monitor = Switch displays
desktop-shortcut-system-monitor = Open the system monitor to see what's running
desktop-shortcut-relight-displays = Light the displays again when one shows no picture
desktop-shortcut-screen-brightness-up = Increase screen brightness
desktop-shortcut-screen-brightness-down = Decrease screen brightness
# Steps through brightness levels, starting over after the brightest
desktop-shortcut-screen-brightness-cycle = Cycle screen brightness
desktop-shortcut-screen-brightness-up-monitor = Increase brightness of the current display
desktop-shortcut-screen-brightness-down-monitor = Decrease brightness of the current display
desktop-shortcut-screen-brightness-cycle-monitor = Cycle brightness of the current display
# $number is the workspace's position, counting from 1
desktop-shortcut-switch-to-workspace = Switch to workspace { $number }
desktop-shortcut-switch-to-workspace-last = Switch to last workspace
desktop-shortcut-switch-to-workspace-left = Switch to workspace on the left
desktop-shortcut-switch-to-workspace-right = Switch to workspace on the right
# $number is the workspace's position, counting from 1
desktop-shortcut-move-to-workspace = Move window to workspace { $number }
desktop-shortcut-move-to-workspace-last = Move window to last workspace
desktop-shortcut-move-to-workspace-left = Move window one workspace to the left
desktop-shortcut-move-to-workspace-right = Move window one workspace to the right
desktop-shortcut-move-to-monitor-left = Move window one monitor to the left
desktop-shortcut-move-to-monitor-right = Move window one monitor to the right
desktop-shortcut-move-to-monitor-up = Move window one monitor up
desktop-shortcut-move-to-monitor-down = Move window one monitor down
desktop-shortcut-show-screenshot-ui = Take a screenshot interactively
desktop-shortcut-screenshot = Take a screenshot
desktop-shortcut-screenshot-window = Take a screenshot of a window
desktop-shortcut-show-screen-recording-ui = Record a screencast interactively
desktop-shortcut-magnifier = Turn the magnifier on or off
desktop-shortcut-screenreader = Turn the screen reader on or off
desktop-shortcut-on-screen-keyboard = Show or hide the on-screen keyboard
desktop-shortcut-increase-text-size = Make text larger
desktop-shortcut-decrease-text-size = Make text smaller
desktop-shortcut-toggle-contrast = Turn high contrast on or off
desktop-shortcut-magnifier-zoom-in = Zoom the magnifier in
desktop-shortcut-magnifier-zoom-out = Zoom the magnifier out
desktop-shortcut-screensaver = Lock the screen
desktop-shortcut-logout = Log out
# Restart the computer
desktop-shortcut-reboot = Restart
# Turn the computer off
desktop-shortcut-shutdown = Power off
desktop-shortcut-keyboard-brightness-up = Brighten the keyboard
desktop-shortcut-keyboard-brightness-down = Dim the keyboard
desktop-shortcut-keyboard-brightness-toggle = Turn the keyboard light on or off
desktop-shortcut-touchpad-toggle = Turn the touchpad on or off
desktop-shortcut-rotate-video-lock = Lock or unlock the screen rotation
desktop-shortcut-rfkill = Turn airplane mode on or off
desktop-shortcut-www = Open the web browser
desktop-shortcut-email = Open the email app
desktop-shortcut-calculator = Open the calculator
desktop-shortcut-media = Open the music player
desktop-shortcut-home = Open the home folder
desktop-shortcut-terminal = Open a terminal
# Verb: open search
desktop-shortcut-search = Search
desktop-shortcut-control-center = Open Settings
desktop-shortcut-volume-mute = Mute or unmute the sound
desktop-shortcut-volume-down = Turn the volume down
desktop-shortcut-volume-up = Turn the volume up
desktop-shortcut-mic-mute = Mute or unmute the microphone
desktop-shortcut-play = Play or pause
desktop-shortcut-pause = Pause playback
desktop-shortcut-stop = Stop playback
# Go to the previous song or video
desktop-shortcut-previous = Previous track
# Go to the next song or video
desktop-shortcut-next = Next track
desktop-shortcut-playback-rewind = Skip back in the track
desktop-shortcut-playback-forward = Skip ahead in the track
# Switches repeating the playlist on or off
desktop-shortcut-playback-repeat = Repeat the playlist or not
# Switches shuffling on or off
desktop-shortcut-playback-random = Shuffle or not
desktop-shortcut-eject = Eject the disc
# Shows a switcher of open apps
desktop-shortcut-switch-applications = Switch applications
desktop-shortcut-switch-windows = Switch windows
desktop-shortcut-switcher-close-window = Close the highlighted window while switching
desktop-shortcut-switch-group = Switch windows of an application
# Moves keyboard focus between the taskbar and other parts of the desktop
desktop-shortcut-switch-panels = Switch system controls
# Like the switchers above, but jumps straight to the next one without showing a switcher
desktop-shortcut-cycle-windows = Switch windows directly
desktop-shortcut-cycle-group = Switch windows of an app directly
desktop-shortcut-show-desktop = Hide all normal windows
# Gives back the keyboard shortcuts after an app took them over, for example a remote desktop or a game
desktop-shortcut-restore-shortcuts = Restore the keyboard shortcuts
desktop-shortcut-activate-window-menu = Activate the window menu
desktop-shortcut-toggle-fullscreen = Toggle fullscreen mode
desktop-shortcut-toggle-maximized = Maximize or restore the window
desktop-shortcut-maximize = Maximize window
# Return a maximized window to its earlier size
desktop-shortcut-unmaximize = Restore window
desktop-shortcut-close = Close window
desktop-shortcut-minimize = Hide window
desktop-shortcut-begin-move = Move window
desktop-shortcut-begin-resize = Resize window
desktop-shortcut-toggle-tiled-left = Snap the window to the left half
desktop-shortcut-toggle-tiled-right = Snap the window to the right half
desktop-shortcut-tiling-focus-left = Focus the window on the left
desktop-shortcut-tiling-focus-right = Focus the window on the right
desktop-shortcut-tiling-focus-up = Focus the window above
desktop-shortcut-tiling-focus-down = Focus the window below
desktop-shortcut-tiling-move-left = Move the window left
desktop-shortcut-tiling-move-right = Move the window right
desktop-shortcut-tiling-move-up = Move the window up
desktop-shortcut-tiling-move-down = Move the window down
desktop-shortcut-tiling-resize-left = Move the window edge left
desktop-shortcut-tiling-resize-right = Move the window edge right
desktop-shortcut-tiling-resize-up = Move the window edge up
desktop-shortcut-tiling-resize-down = Move the window edge down
desktop-shortcut-tiling-toggle-floating = Float or tile the window
desktop-shortcut-tiling-cycle-width = Change the column width
desktop-shortcut-tiling-center-column = Center the column
desktop-shortcut-tiling-maximize-column = Make the column full width
desktop-shortcut-tiling-expand-column = Widen the column into the free space
desktop-shortcut-tiling-focus-first = Focus the first column
desktop-shortcut-tiling-focus-last = Focus the last column
desktop-shortcut-tiling-move-first = Move the column to the start
desktop-shortcut-tiling-move-last = Move the column to the end
desktop-shortcut-tiling-overview = Show the whole strip
desktop-shortcut-tiling-stack-left = Stack into the column on the left
desktop-shortcut-tiling-stack-right = Stack into the column on the right

## Sound
# Name of the recording stream Settings opens to show the microphone level; other sound apps may list it
desktop-sound-meter-stream = Input level
desktop-sound-unavailable = Sound isn't available right now

## Folders
desktop-no-cache-folder = There is no cache folder
desktop-no-data-folder = There is no data folder
desktop-no-config-folder = There is no config folder

## Cursor themes downloaded from GNOME-Look
desktop-cursors-store-unreachable = GNOME-Look can't be reached right now. Check your connection and try again.
# $reason is the message GNOME-Look sent back, usually in English
desktop-cursors-store-failed = GNOME-Look couldn't answer: { $reason }
desktop-cursors-theme-gone = This theme is no longer available
desktop-cursors-download-gone = This download is no longer available
desktop-cursors-download-refused = GNOME-Look couldn't send this download. Try again later.
desktop-cursors-download-too-large = This download is larger than a cursor theme should be
desktop-cursors-download-interrupted = The download stopped before it finished. Try again.
desktop-cursors-unpacks-too-large = This download unpacks to more than a cursor theme should need
desktop-cursors-archive-damaged = This download is damaged or isn't an archive Settings can open
desktop-cursors-not-an-archive = This download isn't an archive Settings can open
desktop-cursors-no-linux-theme = This download doesn't include a cursor theme for Linux
desktop-cursors-theme-unnamed = This theme has no name
# $name is the folder name the theme would get
desktop-cursors-no-free-name = There's no free name for “{ $name }” in the icons folder

## Fonts
# Magpie is the name of the font viewer app
desktop-fonts-magpie-missing = Magpie isn't installed

## Wallpaper
desktop-wallpaper-video-no-picture = This video has no picture

## Keyring
desktop-keyring-not-running = Your saved passwords and keys aren’t available right now
desktop-keyring-denied = Only the installed Settings app can change this
desktop-keyring-unsupported = Passwords and keys can’t do this yet
desktop-keyring-reseal-failed = The security chip couldn’t protect your passwords and keys right now

## Device security
# Suggested file name when saving the drive recovery key
desktop-security-recovery-file-name = Recovery key.txt
# Heading of a saved or printed recovery key
desktop-security-recovery-title = Recovery key
# Below the heading; $computer is the computer's name
desktop-security-recovery-subject = For { $computer }
# Below the key
desktop-security-recovery-explanation = If your computer asks for a recovery key when it starts, type this key to unlock its disk. Keep it somewhere other than the computer itself, such as on paper or in a password manager.
# Title of the file chooser
desktop-security-recovery-save = Save recovery key
desktop-security-recovery-not-saved = The recovery key couldn’t be saved
desktop-security-recovery-not-printed = The recovery key couldn’t be printed
desktop-security-usb-unavailable = USB protection isn't available on this computer
# Title of the file chooser for adding a key that may sign in over SSH
desktop-remote-login-choose-title = Choose a Public Key
# File type filter in that file chooser
desktop-remote-login-filter = SSH public keys
desktop-remote-login-unreadable = This file can't be read as an SSH public key

## Shared
desktop-admin-required = Administrator rights are needed to change this

## About
# Disks is the name of an app
desktop-about-disks-missing = Disks isn't installed

## Apps
desktop-apps-uninstalled = This app is no longer installed
desktop-apps-no-longer-starts = This app no longer starts automatically
desktop-apps-cannot-autostart = This app can't start automatically

## Login screen
# $property is a technical property name the login screen should have reported
desktop-login-missing-property = The login screen left out { $property }

## Custom system sounds

# Title of the file picker
desktop-sound-choose-title = Choose a Sound
# Title of the folder picker
# Name of the file type filter in the file picker
desktop-sound-filter = Audio files
desktop-sound-unopenable = This file can't be opened
# $name is a file name
desktop-sound-unplayable = { $name } can't be played. Try another audio file.
# $name is a file name
desktop-sound-too-long = { $name } is too long. A system sound can be up to { $seconds } seconds.
desktop-sound-set-empty = This folder has no files named after a system sound.
desktop-sound-set-unusable = None of the sounds in this folder can be used.

## Picture chooser for the login screen wallpaper and account pictures
# Title of the file chooser
desktop-picture-choose-title = Choose a Picture
# File type filter in the file chooser
desktop-picture-filter = Images
desktop-picture-unopenable = This picture can't be opened

## Updates
# Notification shown once when an NVIDIA graphics card could use NVIDIA's driver
desktop-updates-nvidia-summary = Get the most out of your NVIDIA graphics
desktop-updates-nvidia-body = Switch to NVIDIA's own driver in Settings.
# Button on the update notifications (verb)
desktop-updates-notification-open = Open
desktop-updates-already-downloading = Something is already being downloaded.
desktop-updates-system-busy = Something else is changing the system right now.
desktop-updates-already-installing = Something is already being installed.
# Name for a device's firmware when the device has no name
desktop-updates-firmware-unnamed = Device firmware
desktop-updates-firmware-current = This device is already up to date.
desktop-updates-firmware-no-download = This update can't be downloaded.

# Title of the folder chooser that opens a folder to a sandboxed app

## Erasing the computer

desktop-erase-unavailable = This computer can’t be erased from here
desktop-wallpaper-unopenable = This file can't be opened
desktop-wallpaper-add-title = Add Wallpapers
desktop-wallpaper-add-filter = Images and videos
desktop-themes-unreadable = This file isn't a Luft theme
desktop-themes-not-yours = Only themes you made can be changed
desktop-themes-missing = This theme is gone
desktop-themes-invalid = This theme's { $key } setting can't be used
desktop-themes-copy = { $name } copy
desktop-themes-export-title = Export Theme
desktop-themes-import-title = Import Theme
desktop-themes-filter = Luft themes
desktop-wallpaper-pick-folder = Choose a Folder
desktop-wallpaper-pick = Choose a Picture
desktop-wallpaper-empty-folder = This folder has no pictures.
desktop-themes-managed = The { $key } setting is managed by your organization.
desktop-cursors-not-removable = This cursor theme can’t be removed.
desktop-cursors-nothing-to-preview = There are no cursors to preview.
