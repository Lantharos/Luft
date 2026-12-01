## Desktop

# Menu shown when right-clicking the desktop.
desktop-menu-wallpaper = Change wallpaper
desktop-menu-display-settings = Display settings
desktop-menu-terminal = Terminal
desktop-menu-settings = Settings

## Desktop icons

# Names of the icons on the desktop for the home folder and the trash.
desktop-icons-home = Home
desktop-icons-trash = Trash
# Right-click menu of icons on the desktop. "Open" is a verb.
desktop-icons-open = Open
desktop-icons-open-with = Open with
desktop-icons-cut = Cut
desktop-icons-copy = Copy
desktop-icons-duplicate = Duplicate
desktop-icons-rename = Rename
desktop-icons-move-to-trash = Move to trash
# Shown for a drive that can be taken out of the computer.
desktop-icons-eject = Eject
# Shown for a drive or network location that stays connected.
desktop-icons-unmount = Disconnect
# Name of a drive Windows is installed on when it has no name of its own.
desktop-icons-windows = Windows
desktop-icons-empty-trash = Empty trash
# Right-click menu of the desktop itself.
desktop-icons-new-folder = New folder
desktop-icons-paste = Paste
desktop-icons-arrange = Arrange icons
desktop-icons-arrange-grid = In a grid
desktop-icons-arrange-free = Where you put them
desktop-icons-sort = Sort by
desktop-icons-sort-name = Name
desktop-icons-sort-kind = Kind
desktop-icons-sort-modified = Date modified
desktop-icons-settings = Desktop settings
# Name of a new folder made on the desktop, before it is renamed.
desktop-icons-new-folder-name = New folder
# Name of a copy of a file. $name is the original name without its extension.
desktop-icons-copy-name = { $name } copy
# Name given to a file when one with its name is already there. $name is the name without its extension, $number counts up from 2.
desktop-icons-numbered-name = { $name } ({ $number })
# Asked before emptying the trash from the desktop.
desktop-icons-empty-trash-title = Empty the trash?
desktop-icons-empty-trash-description = { $count ->
    [one] The item in the trash will be deleted for good.
   *[other] The { $count } items in the trash will be deleted for good.
}
desktop-icons-cancel = Cancel
# Notifications when something done with desktop icons doesn't work. $name is the file or drive.
desktop-icons-open-failed = Couldn't open { $name }
desktop-icons-eject-failed = Couldn't disconnect { $name }
desktop-icons-rename-failed = Couldn't rename { $name }
desktop-icons-copy-failed = Couldn't copy or move the files
desktop-icons-trash-failed = Couldn't move the files to the trash
desktop-icons-new-folder-failed = Couldn't make a new folder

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
