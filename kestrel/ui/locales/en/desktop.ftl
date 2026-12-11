## Taskbar

# Screen-reader label of the Gust button on the taskbar.
taskbar-gust = Gust
# Screen-reader label of the status area button that opens quick settings.
taskbar-quick-settings = Quick settings
# Screen-reader label of the clock button that opens notifications and the calendar.
taskbar-notifications-and-date = Notifications and date
# Screen-reader label of the button at the end of the taskbar's apps that lists the apps there is no room for.
taskbar-more-apps = More apps
# Taskbar right-click menu item and screen-reader label of the corner area that minimizes all windows. "Show" is a verb.
taskbar-show-desktop = Show desktop
# Taskbar right-click menu item that opens the system monitor app.
taskbar-system-monitor = System monitor
taskbar-send = Send to a device…
taskbar-settings = Customise taskbar
# Name of the part of the taskbar that holds pinned and running apps, read out while people move it.
taskbar-arrange-dock = Apps
# Menu of the keyboard layout indicator. "Show" is a verb.
taskbar-show-keyboard-layout = Show keyboard layout
taskbar-keyboard-settings = Keyboard settings
# Right-click menu of the quick settings button.
taskbar-network-settings = Network settings
taskbar-sound-settings = Sound settings
# Right-click menu of the clock.
taskbar-date-time-settings = Date and time settings
# Screen-reader label of the thin strip shown in tablet mode instead of the taskbar.
taskbar-show-taskbar = Show taskbar

## App menu (right-click on a taskbar app)

# "Open" is a verb: opens or brings up the app.
window-menu-open = Open
window-menu-new-window = New window
# Verb: restores a minimized window.
window-menu-restore = Restore
window-menu-minimize = Minimize
window-menu-maximize = Maximize
window-menu-unmaximize = Unmaximize
window-menu-pin = Pin to taskbar
window-menu-unpin = Unpin from taskbar
# Opens Barometer, the system monitor, at this app's row.
window-menu-show-in-barometer = Show in Barometer
# $count is the number of open windows of the app that this closes.
window-menu-close = { $count ->
    [one] Close window
   *[other] Close all windows
}

## Context menus

# Row at the top of a submenu that goes back to the parent menu.
context-menu-back = Back

## Window previews (hovering a taskbar app)

# Screen-reader label of the close button on a window preview. $title is the window title.
previews-close-window = Close { $title }

## Tray

# Screen-reader label of the taskbar button that lists the background apps' tray icons.
tray-apps = Tray apps
# First item in a tray app's menu. $appName is the app's name. "Open" is a verb.
tray-open-app = Open { $appName }

## Board (tablet window layout)

# Screen-reader label of the corner button that opens Gust.
board-open-gust = Open Gust
# Screen-reader label of the corner button that shows every open window.
board-show-all-windows = Show all windows
# Screen-reader label of the corner pill with the clock and battery.
board-quick-settings = Quick settings

## Task view

# Screen-reader label of the close button on a window card.
task-view-close-window = Close window
# Name of a workspace. $number counts from 1.
task-view-desktop = Workspace { $number }

## Snap layouts

# Screen-reader label of one area in the snap layouts popup. $width and $height are the percentage of the screen (0 to 100) the window would take; place the percent sign the way your language does.
snap-zone = Snap to { $width }% by { $height }% area

## Window title bars

# Screen-reader labels of the title bar buttons Kestrel draws for apps that don't draw their own.
title-bar-minimize = Minimize
title-bar-maximize = Maximize
title-bar-close = Close

## Window resizing

# Size of a window while it's resized, in pixels
window-resize-size = { $width } × { $height }

## App not responding

# $appName is the name of the app that stopped responding
close-dialog-title = “{ $appName }” isn’t responding
close-dialog-description = Force quitting it may lose unsaved work.
# Button
close-dialog-force-quit = Force quit
# Button
close-dialog-wait = Wait

## Display mode switcher, keep each label under about 15 characters

# Show the same picture on every display
switch-monitor-mirror = Mirror
# Spread the desktop across all displays
switch-monitor-join = Join displays
# Use only the external displays
switch-monitor-external-only = External only
# Use only the laptop's own display
switch-monitor-built-in-only = Built-in only

## Ctrl+Alt+Tab switcher, which moves keyboard focus between parts of the desktop

ctrl-alt-tab-windows = Windows

## Window menu, opened by right-clicking a window's title bar

title-bar-menu-screenshot = Take screenshot
# Minimizes the window
title-bar-menu-hide = Hide
# Returns a maximized window to its previous size
title-bar-menu-restore = Restore
title-bar-menu-maximize = Maximize
# Verb: starts moving the window with the keyboard or mouse
title-bar-menu-move = Move
# Verb: starts resizing the window with the keyboard or mouse
title-bar-menu-resize = Resize
title-bar-menu-always-on-top = Always on top
title-bar-menu-see-through = See-through
# Keeps the window on every workspace
title-bar-menu-always-on-visible-workspace = Show on all workspaces
title-bar-menu-workspace-left = Move to workspace on the left
title-bar-menu-workspace-right = Move to workspace on the right
title-bar-menu-workspace-up = Move to workspace above
title-bar-menu-workspace-down = Move to workspace below
title-bar-menu-monitor-up = Move to display above
title-bar-menu-monitor-down = Move to display below
title-bar-menu-monitor-left = Move to display on the left
title-bar-menu-monitor-right = Move to display on the right
title-bar-menu-close = Close

## Desktop widgets

widgets-menu-options = Widget options
widgets-menu-remove = Remove widget
# Screen-reader label of the button on a widget while editing.
widgets-remove = Remove { $name }
# The two looks of widgets while editing: on glass tiles, or text straight on the wallpaper.
widgets-look-glass = Glass
widgets-look-plain = Plain
widgets-search = Search widgets
widgets-search-nothing = No widgets found
# Button that keeps the changed options of a widget.
widgets-earlier = Earlier
widgets-later = Later

widgets-category-time = Time
widgets-category-calendar = Calendar
widgets-category-weather = Weather
widgets-category-photos = Photos
widgets-category-system = System
widgets-category-notes = Notes

widgets-today = Today
widgets-tomorrow = Tomorrow
widgets-yesterday = Yesterday
widgets-now = Now
widgets-minutes = { $minutes ->
    [one] { $minutes } minute
   *[other] { $minutes } minutes
}
widgets-hours = { $hours ->
    [one] { $hours } hour
   *[other] { $hours } hours
}
# A length of time, such as "2 h 15 min".
widgets-hours-minutes = { $hours } h { $minutes } min

widgets-digital-clock = Clock
# The cities a large clock shows next to the local time.
widgets-digital-clock-cities = Other cities
widgets-analog-clock = Analog clock
widgets-analog-clock-seconds = Second hand
widgets-world-clocks = World clocks
widgets-world-clocks-cities = Cities
# Shown instead of the hours a city is ahead or behind when it keeps the same time.
widgets-world-clocks-same = Local
widgets-world-clocks-ahead = { $hours } h ahead
widgets-world-clocks-behind = { $hours } h behind
# A city that's on another day, such as "Tomorrow, 9 h ahead".
widgets-world-clocks-day = { $day }, { $shift }
widgets-cities-search = Add a city
widgets-sun-arc = Sun
widgets-sunrise = Sunrise { $time }
widgets-sunset = Sunset { $time }
widgets-sun-arc-dark-in = Dark in { $length }
widgets-sun-arc-light-in = Light in { $length }
widgets-sun-arc-unknown = Waiting for your location
# Such as "9 h 12 min of daylight".
widgets-sun-arc-daylight = { $length } of daylight

widgets-month-calendar = Month
widgets-up-next = Up next
widgets-up-next-join = Join
widgets-up-next-nothing = Nothing else today
widgets-all-day = All day
# An event's time and where it is, such as "10:00 – 11:00, Room 2".
widgets-event-where = { $time }, { $place }
widgets-calendars = Calendars
widgets-calendars-none = No calendars yet
widgets-countdown = Countdown
widgets-countdown-what = What
widgets-countdown-placeholder = Holidays
widgets-countdown-when = When
widgets-countdown-day = Day
widgets-countdown-time = Time
widgets-countdown-pick = Pick a day in its options
widgets-countdown-days = { $days ->
    [one] day
   *[other] days
}
widgets-countdown-today = Now
widgets-countdown-part-weeks = { $count ->
    [one] week
   *[other] weeks
}
widgets-countdown-part-days = { $count ->
    [one] day
   *[other] days
}
widgets-countdown-part-hours = { $count ->
    [one] hour
   *[other] hours
}

widgets-weather = Weather
widgets-weather-unknown = No weather yet
# Today's highest and lowest temperature.
widgets-weather-high-low = High { $high }, low { $low }
# Such as "Rain from 15".
widgets-weather-from = { $condition } from { $time }
widgets-weather-clear = Clear
widgets-weather-clouds = Cloudy
widgets-weather-fog = Fog
widgets-weather-drizzle = Drizzle
widgets-weather-rain = Rain
widgets-weather-snow = Snow
widgets-weather-storm = Storm
widgets-moon-phase = Moon
widgets-moon-new = New moon
widgets-moon-waxing-crescent = Waxing crescent
widgets-moon-first-quarter = First quarter
widgets-moon-waxing-gibbous = Waxing gibbous
widgets-moon-full = Full moon
widgets-moon-waning-gibbous = Waning gibbous
widgets-moon-last-quarter = Last quarter
widgets-moon-waning-crescent = Waning crescent
widgets-moon-full-in = { $days ->
    [0] Full tonight
    [one] Full tomorrow
   *[other] Full in { $days } days
}
widgets-moon-new-in = { $days ->
    [0] New tonight
    [one] New tomorrow
   *[other] New in { $days } days
}
# How much of the moon is lit, such as "87% lit".
widgets-moon-lit = { $percent }% lit

widgets-photo = Photo
widgets-photo-stack = Photo stack
widgets-photo-none = No photos here
widgets-photo-source = Photos from
widgets-photo-folder = A folder
widgets-photo-one = One photo
widgets-photo-photos = Photos
widgets-photo-choose-folder = Choose a folder
widgets-photo-choose-photo = Choose a photo
# Button showing no photo is picked yet; opens a file chooser
widgets-photo-pick = Choose a photo…
widgets-photo-every = Next photo
widgets-photo-every-5 = Every 5 minutes
widgets-photo-every-30 = Every 30 minutes
widgets-photo-every-60 = Every hour
widgets-photo-every-1440 = Every day

widgets-battery = Batteries
# The PC's own battery, next to those of connected devices.
widgets-battery-computer = This computer
widgets-battery-charging = Charging
widgets-battery-full = Charged
widgets-battery-plugged = Plugged in
widgets-battery-left = { $length } left
widgets-battery-until-full = Full in { $length }
widgets-battery-none = No batteries
widgets-storage = Storage
# Such as "of 512 GB".
widgets-storage-free-of = free of { $size }
# Such as "120 GB free", under another drive.
widgets-storage-free = { $size } free
widgets-storage-apps = Apps
widgets-storage-documents = Documents
widgets-storage-pictures = Pictures
widgets-storage-music = Music
widgets-storage-videos = Videos
widgets-storage-downloads = Downloads
widgets-storage-other = System and other
widgets-network = Network
widgets-network-offline = Offline
# How fast data comes down or goes up, such as "1.2 MB/s".
widgets-network-rate = { $size }/s
widgets-network-megabits = { $speed } Mb/s
widgets-network-gigabits = { $speed } Gb/s
widgets-network-signal = Signal
widgets-network-speed = Speed
widgets-network-address = Address
widgets-network-today = Used today

widgets-sticky-note = Sticky note
widgets-sticky-note-paper = Paper
widgets-sticky-note-title = Title
widgets-sticky-note-text = Write something
widgets-paper-yellow = Yellow
widgets-paper-pink = Pink
widgets-paper-green = Green
widgets-paper-blue = Blue
widgets-quick-note = Quick note
widgets-quick-note-placeholder = Jot something down
widgets-quick-note-pin = Pin as a sticky note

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

## Alerts apps show over their windows

alert-details = Details

## Customising

customise-cancel = Cancel
customise-done = Done
customise-themes = Themes
customise-colour = Colour
customise-pure-black = Pure black
# Style that switches between light and dark on a schedule.
customise-auto = Auto
customise-schedule-sunset = Sunset to sunrise
customise-schedule-custom = Set hours
customise-dark-from = Dark from
customise-light-from = Light from
customise-earlier = Earlier
customise-later = Later
customise-pure-black-night = Pure black at night
customise-desktop = Desktop
customise-lock-screen = Lock screen
customise-light = Light
customise-dark = Dark
customise-round = Round
customise-square = Square
# Swatch that takes the accent colour from the wallpaper.
customise-accent-wallpaper = From the wallpaper
# Swatch with another of the wallpaper's colours, besides the one it gives by itself.
customise-accent-wallpaper-other = Another colour from the wallpaper
customise-accent-white = White
customise-accent-custom = Custom colour
# Slider that picks the custom accent colour's hue.
customise-hue = Hue
customise-add-widget = Add widget
customise-theme-name = Theme name
customise-save = Save
# The title of the sample window that stands in for every app's while customising.
# Knob on the sample window's corner that switches windows between round and square corners.
customise-corners = Window corners
customise-wallpaper = Wallpaper
customise-wallpapers = Wallpapers
# Sets a wallpaper for both the light and the dark style.
customise-wallpaper-both = Light and dark
customise-font-interface = Interface
customise-font-monospace = Monospace
customise-cursors = Cursors
customise-cursor-get = Get more cursors
customise-cursor-folder = Open folder
# $theme is the cursor theme's name
customise-cursor-remove = Remove { $theme }
# $theme is the cursor theme's name
customise-cursor-remove-sure = Remove { $theme } for good
customise-more = More…
customise-more-fonts = More fonts…
customise-fonts = Fonts
customise-find-font = Find a font
# The collection of pictures in the person's own Wallpapers folder.
customise-wallpaper-yours = Yours
customise-wallpaper-file = Choose a picture
customise-wallpaper-fill = Fill the screen
customise-wallpaper-fit = Fit on the screen
customise-wallpaper-center = Centre
customise-wallpaper-tile = Tile
customise-wallpaper-stretch = Stretch
customise-wallpaper-span = Span across displays
customise-wallpaper-theme = Theme from this wallpaper
customise-desktop-icons = Icons on the desktop
# The pointer drawn on the sample window, picked to change the cursor.
customise-cursor = Pointer
customise-cursor-size = Pointer size { $size }
customise-icons-small = Small icons
customise-icons-medium = Medium icons
customise-icons-large = Large icons
customise-icons-grid = Keep in a grid
customise-icons-free = Leave where they're dropped
customise-icons-by-name = Sort by name
customise-icons-by-kind = Sort by kind
customise-icons-by-modified = Sort by date modified
customise-icons-home = Home folder
customise-icons-trash = Trash
customise-icons-drives = Drives
customise-icons-network = Network locations
customise-taskbar-bar = Bar
customise-taskbar-separate = Islands
customise-taskbar-floating = Floating
customise-taskbar-glass = Glass
customise-taskbar-solid = Solid
customise-taskbar-transparent = Clear
customise-taskbar-accent = Accent
# Button that puts the taskbar's islands back where they start out.
customise-taskbar-reset = Default layout
customise-taskbar = Taskbar
customise-taskbar-shown = Show the taskbar
customise-taskbar-auto-hide = Hide it
customise-taskbar-hide-never = Never
customise-taskbar-hide-windows = Near windows
customise-taskbar-hide-always = Always
customise-taskbar-pinned = Show pinned apps
customise-taskbar-badges = Badges on app icons
customise-taskbar-flash = Flash app icons
customise-taskbar-per-workspace = Only windows on this workspace
customise-taskbar-every-display = Show on every display
customise-taskbar-per-display = Only windows on the same display
customise-gust-panel = Pinned apps beside the taskbar
customise-gust-palette = Every app in the middle
customise-gust-pin-new = Pin new apps
customise-gust-button = Gust button
customise-gust = Gust
customise-gust-web = Search the web with
# Names of Luft's kinds of glass.
customise-glass = Glass
customise-glass-luca = Luca
customise-glass-maris = Maris
customise-glass-niko = Niko
customise-glass-rina = Rina
customise-glass-frost = Frost
customise-glass-widgets = Widgets
customise-glass-see-through = See-through windows
customise-glass-blurs = Blur
customise-glass-wallpaper-only = Blur only the wallpaper
customise-glass-power-saver = Only the wallpaper on power saver
customise-accent = Accent
customise-icons-default = Original icons
customise-icons-tinted = Tinted icons
customise-icons-clear = Clear icons
customise-icons-monochrome = Monochrome icons
customise-tint-blue = Blue
customise-tint-teal = Teal
customise-tint-green = Green
customise-tint-yellow = Yellow
customise-tint-orange = Orange
customise-tint-red = Red
customise-tint-pink = Pink
customise-tint-purple = Purple
customise-tint-slate = Slate
customise-match-apps = Match other apps
customise-wallpaper-shuffle = Shuffle
customise-wallpaper-every = Every
customise-wallpaper-every-5 = 5 min
customise-wallpaper-every-15 = 15 min
customise-wallpaper-every-60 = Hour
customise-wallpaper-every-180 = 3 hours
customise-wallpaper-every-1440 = Day
customise-wallpaper-next = Next wallpaper
customise-wallpaper-battery = Play videos on battery
customise-notifications = Notifications
customise-lock-notifications = Show notifications
customise-lock-notification-content = Show what they say
customise-theme-import = Import a theme
customise-import = Import
customise-theme-files = Luft themes
customise-theme-update = Update
customise-theme-rename = Rename
customise-theme-duplicate = Duplicate
customise-theme-export = Export
customise-theme-delete = Delete
customise-theme-delete-sure = Delete for good
# Name for a copy of a theme.
customise-theme-copy = { $name } copy
customise-theme-unreadable = This file isn't a theme Luft can read
customise-theme-not-exported = The theme couldn't be saved there
customise-fonts-manage = Manage fonts
