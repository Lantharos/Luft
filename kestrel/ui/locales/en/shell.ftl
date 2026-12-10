## Desktop

# Menu shown when right-clicking the desktop. Customise opens editing the desktop and lock screen in place.
desktop-menu-customise = Customise
desktop-menu-wallpaper = Change wallpaper
desktop-menu-display-settings = Display settings
desktop-menu-terminal = Terminal
desktop-menu-settings = Settings

## Customising

customise-cancel = Cancel
customise-done = Done
customise-back = Back
# Opens the themes, light or dark, the accent colour and the corners.
customise-look = Look
customise-desktop = Desktop
customise-lock-screen = Lock screen
customise-light = Light
customise-dark = Dark
customise-round = Round
customise-square = Square
# Swatch that takes the accent colour from the wallpaper.
customise-accent-wallpaper = From the wallpaper
customise-add-widget = Add widget
customise-save-theme = Save as theme
customise-theme-name = Theme name
customise-save = Save
# The collection of pictures in the person's own Wallpapers folder.
customise-wallpaper-yours = Yours
customise-wallpaper-hint = Change wallpaper
customise-taskbar-hint = Drag to move
customise-wallpaper-file = Choose a picture
customise-taskbar-bar = Bar
customise-taskbar-separate = Islands
customise-taskbar-floating = Floating
customise-taskbar-glass = Glass
customise-taskbar-solid = Solid
customise-taskbar-transparent = Clear
customise-taskbar-accent = Accent
customise-taskbar-arrange = Arrange items

## Battery

# Screen-reader label of the battery icon. $percentage is the charge from 0 to 100; write the percent sign the way your language does (e.g. "57 %").
battery-level = { $status ->
    [charging] Battery { $percentage }%, charging
    [full] Battery { $percentage }%, fully charged
    [plugged] Battery { $percentage }%, plugged in
   *[discharging] Battery { $percentage }%
}

## Key names
## Used to build keyboard shortcut labels such as "Ctrl+Alt+T". Use the names printed on keyboards in your language.

keys-super = Super
keys-ctrl = Ctrl
keys-alt = Alt
keys-shift = Shift
keys-meta = Meta
keys-hyper = Hyper
keys-enter = Enter
keys-escape = Esc
keys-space = Space
keys-tab = Tab
keys-backspace = Backspace
keys-delete = Delete
keys-insert = Insert
keys-home = Home
keys-end = End
keys-page-up = Page Up
keys-page-down = Page Down
keys-print-screen = Print Screen

# Shown instead of a time on notifications from the last few minutes
date-just-now = Just now

## Ctrl+Alt+Tab switcher, which moves keyboard focus between parts of the desktop

# The taskbar
ctrl-alt-tab-panel = Taskbar

## System notifications

# Notification shown when a developer tool turns off app sandboxing restrictions
unsafe-mode-title = Unsafe mode is on
unsafe-mode-body = Apps are no longer limited in what they can reach on this computer.
# Notification button, turns unsafe mode off again
unsafe-mode-undo = Undo
privileged-user-title = You’re signed in as the administrator
privileged-user-body = Everything you open can change the whole system. Sign in with a normal account when you can.

## Starting programs

# Notification title when a program can't be started. $command is the command that failed
spawn-failed = Couldn’t start “{ $command }”

## Text field context menu

entry-menu-copy = Copy
entry-menu-paste = Paste
# Menu item that reveals the characters typed into a password field
entry-menu-show-text = Show text
# Menu item that hides the characters typed into a password field again
entry-menu-hide-text = Hide text
# Warning under password fields
entry-caps-lock-on = Caps Lock is on

## Calendar

# The calendar kept on this computer
calendar-personal = Personal
