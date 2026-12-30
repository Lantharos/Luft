## Glass materials

settings-appearance-glass-luca = Luca
settings-appearance-glass-maris = Maris
settings-appearance-glass-rina = Rina

## Fonts

settings-fonts-all = All fonts
settings-fonts-search = Search fonts
settings-fonts-no-match = No font is called that
# A sentence that shows off each font. Pick a short pangram (a sentence that uses every letter) in your language.
settings-fonts-sample = The quick brown fox jumps over the lazy dog
# Tooltip; $family is a font name
settings-fonts-open = Open { $family }
settings-fonts-styles = { $count ->
    [one] { $count } style
   *[other] { $count } styles
}
# Screen-reader label of a font's menu button; $family is a font name
settings-fonts-more-for = More for { $family }
# Tooltip of a font's menu button
settings-fonts-more = More
settings-fonts-use-interface = Use as system font
settings-fonts-use-monospace = Use as monospace font
# Menu item, verb
settings-fonts-remove = Remove

## Cursors

settings-cursors-size-default = Default
settings-cursors-size-medium = Medium
settings-cursors-size-large = Large
settings-cursors-size-larger = Larger
settings-cursors-size-largest = Largest
settings-cursors-store = Get cursors
settings-cursors-search = Search cursors
# Label of the sort order choice
settings-cursors-order = Order
settings-cursors-order-popular = Popular
settings-cursors-order-rating = Top rated
settings-cursors-order-newest = New
settings-cursors-load-failed = Cursors can’t be loaded
settings-cursors-try-again = Try again
settings-cursors-no-match = Nothing matches “{ $query }”
settings-cursors-empty = No cursors here yet
settings-cursors-no-match-description = Try a shorter search or another word
settings-cursors-store-description = Themes shared by the GNOME-Look community
settings-cursors-previous = Previous
settings-cursors-next = Next
settings-cursors-page = Page { $page } of { $pages }
# $downloads is $count already shortened, like 1.2K
settings-cursors-downloads = { $count ->
    [one] { $downloads } download
   *[other] { $downloads } downloads
}
# Screen-reader label of the progress bar; $name is a cursor theme name
settings-cursors-installing = Installing { $name }
settings-cursors-in-use = In use
# Button, verb: switch to this installed theme
settings-cursors-use = Use
# Button, verb: download and install this theme
settings-cursors-get = Get
settings-cursors-choose-download = Choose a download for { $name }
settings-cursors-view-online = View online

## Window tiling

settings-tiling-mode = Arrange windows
settings-tiling-mode-off = Off
settings-tiling-mode-tiling = Tiling
settings-tiling-mode-scrolling = Scrolling
settings-tiling-layout = Layout
settings-tiling-layout-dwindle = Spiral
settings-tiling-layout-master = Main and stack
settings-tiling-gaps = Gaps
settings-tiling-gaps-none = None
settings-tiling-gaps-small = Small
settings-tiling-gaps-medium = Medium
settings-tiling-gaps-large = Large
settings-tiling-new-windows = New windows open
settings-tiling-new-beside = Next to the focused window
settings-tiling-new-at-end = At the end
settings-tiling-shortcuts = Tiling shortcuts
settings-board = Board
settings-board-description = Press Super twice or swipe up with four fingers to lay out a workspace's windows side by side
settings-hot-corners = Hot corners
settings-hot-corners-description = Pause the pointer in either top corner to open Task View
settings-see-through = See-through windows
settings-see-through-description = Apps you add here let the desktop show through their windows
settings-see-through-app = See-through { $app }
settings-see-through-remove = Remove { $app }
settings-see-through-add = Add an app…
settings-see-through-add-title = Make an app see-through
settings-see-through-amount = How see-through
settings-see-through-text = Keep text solid
settings-see-through-text-description = Only the window's background turns see-through

## Accessibility

settings-accessibility-seeing = Seeing
settings-accessibility-screen-reader = Screen reader
settings-accessibility-zoom = Zoom
settings-accessibility-zoom-level = Zoom level
# Magnification factor, like 2×
settings-accessibility-zoom-factor = { NUMBER($factor, maximumFractionDigits: 2) }×
settings-accessibility-large-text = Large text
settings-accessibility-high-contrast = High contrast
settings-accessibility-motion = Motion
settings-accessibility-motion-full = Full
settings-accessibility-motion-reduced = Reduced
settings-accessibility-motion-off = Off
settings-accessibility-cursor-size = Cursor size
settings-accessibility-typing = Typing
settings-accessibility-osk = On-screen keyboard
settings-accessibility-typing-assist = Typing assist
# How many typing assists are on
settings-accessibility-typing-assist-count = { $count ->
    [0] Off
    [one] { $count } on
   *[other] { $count } on
}
settings-accessibility-sticky-keys = Sticky keys
settings-accessibility-slow-keys = Slow keys
settings-accessibility-slow-keys-delay = Slow keys delay
settings-accessibility-bounce-keys = Bounce keys
settings-accessibility-bounce-keys-delay = Bounce keys delay
settings-accessibility-pointing = Pointing
settings-accessibility-mouse-keys = Mouse keys
settings-accessibility-dwell = Click by resting the pointer
# Followed by a duration slider
settings-accessibility-dwell-time = Rest for
settings-accessibility-hold = Hold to right-click
# Followed by a duration slider
settings-accessibility-hold-time = Hold for
settings-accessibility-shake-pointer = Shake to find the pointer
# Ctrl is the key name; use the one printed on keyboards in your language
settings-accessibility-locate-pointer = Press Ctrl to find the pointer
settings-accessibility-hearing = Hearing
settings-accessibility-flash = Flash for alert sounds
# What flashes for alert sounds
settings-accessibility-flash-type = Flash
settings-accessibility-flash-window = Window
settings-accessibility-flash-screen = Screen

## Extensions

settings-extensions-none = No extensions are installed
settings-extensions-needs-volume = Extensions from schelf.store need Luft's encrypted volume, which this computer doesn't have.
settings-extensions-unavailable = Extensions can't be shown while the desktop isn't running.
# Screen-reader label of the switch that turns an extension on; $name is the extension's name
settings-extensions-on = Turn on { $name }
# Title of the switch that turns an extension on, on its own page
settings-extensions-enabled = Turned on
settings-extensions-failed = Turned off because it stopped working
settings-extensions-crashed = Turned off because the desktop restarted twice while it ran
settings-extensions-invalid = Can't run on this version of Luft
# $version is the version of Luft the extension needs, such as "1.2"
settings-extensions-needs-newer-luft = Needs Luft { $version } or newer. It turns on by itself once Luft is updated.
settings-extensions-store-only = Only runs once schelf.store approved it to run inside Luft
settings-extensions-from-store = From schelf.store, approved to run inside Luft
settings-extensions-from-store-sandboxed = From schelf.store. It runs in a sandbox and can only do what's listed
settings-extensions-from-development = From a development folder, running inside this build of Luft
settings-extensions-from-own = From your own folder. It runs in a sandbox and can only do what's listed
settings-extensions-from-copy = A copy you installed from your own folder. Nobody reviewed it
settings-extensions-from-folder = From your own folder, approved to run inside Luft. Nobody reviewed it
settings-extensions-store-only-unreviewed = Only runs inside Luft, which needs Developer tools to be on
settings-extensions-unreviewed-copy = Not reviewed, runs inside Luft as a copy
settings-extensions-unreviewed-copy-sandboxed = Not reviewed, a copy that runs in a sandbox while Developer tools is off
settings-extensions-unreviewed-folder = Not reviewed, runs inside Luft from its folder
settings-extensions-unreviewed-folder-sandboxed = Not reviewed, runs in a sandbox while Developer tools is off
# Shown on an extension nobody reviewed while the person's organization doesn't let such extensions run
settings-extensions-unreviewed-managed = Your organization doesn't allow extensions nobody reviewed, so this one doesn't run
# $note says the extension wasn't reviewed and how it runs, $rest is its description or what's wrong with it
settings-extensions-unreviewed-summary = { $note } · { $rest }
settings-extensions-inside = Inside Luft
settings-extensions-inside-description = Developer tools is on, so you can run this extension inside Luft even though nobody reviewed it.
settings-extensions-inside-needs-volume = This computer doesn't have the encrypted volume Luft keeps what runs inside it on.
settings-extensions-copy = Install a copy
settings-extensions-copy-description = For an extension you trust. The copy keeps running as it is now
settings-extensions-folder = Run from its folder
settings-extensions-folder-description = For an extension you're making. Your changes run when you reload it
settings-extensions-copy-title = Install a copy of { $name }?
settings-extensions-folder-title = Run { $name } from its folder?
settings-extensions-unreviewed-warning = Nobody has reviewed { $name }. Inside Luft it can see everything you type, read what's on your screen and do anything you can do.
settings-extensions-copy-explained = Luft keeps a copy of it as it is now, where no program can change it.
settings-extensions-folder-explained = It runs from this folder, so your changes run each time you reload it:
settings-extensions-folder-only-yours = Any program that can change this folder can then run inside Luft too. Only do this for an extension you're making yourself.
settings-extensions-reload = Run your latest changes
settings-extensions-reload-description = Starts it again with what's in its folder now
settings-extensions-reload-action = Reload
settings-extensions-stop-inside = Stop running inside Luft
settings-extensions-stop-copy-description = Removes the copy. The extension in your own folder runs in its sandbox again
settings-extensions-stop-folder-description = It goes back to running in its sandbox
settings-extensions-stop = Stop
settings-extensions-forget = Take back the approval
settings-extensions-forget-description = It stays in its sandbox when Developer tools is on again
settings-extensions-forget-action = Take back
# $count is how many other copies of the extension there are
settings-extensions-ignored = { $count ->
    [one] A copy in your own folder is ignored
   *[other] Copies in your own folder are ignored
}
settings-extensions-problem = What went wrong
settings-extensions-settings = Settings
settings-extensions-permissions = What it can do
settings-extensions-permission-wallpaper = Draw over the wallpaper
settings-extensions-permission-quick-settings = Add tiles to quick settings
settings-extensions-permission-taskbar = Add buttons to the taskbar
settings-extensions-permission-search = Add results to search
settings-extensions-permission-notifications = Send notifications
settings-extensions-permission-weather = See the weather where you are
settings-extensions-permission-location = See roughly where you are
settings-extensions-permission-media = See and control what's playing
settings-extensions-permission-popups = Show panels and small windows
settings-extensions-permission-typing = Type into other apps
settings-extensions-permission-sounds = Play sounds
settings-extensions-permission-audio-levels = Follow the beat of what's playing
settings-extensions-permission-calls = Know when you're in a call
settings-extensions-permission-locked-sounds = Keep playing sounds while the screen is locked
settings-extensions-permission-input-sounds = Play a sound when you type and click, without seeing your keys
settings-extensions-permission-do-not-disturb = Hold back notifications for a while
settings-extensions-permission-screen-effects = Draw over and change how your windows and the whole screen look
settings-extensions-permission-clipboard = Copy to your clipboard
settings-extensions-permission-file-actions = Add to the menu of files and folders in Rover
settings-extensions-permission-calendar = See your calendars and add one of its own
# $hosts lists the web addresses the extension connects to, such as "app.pult.sh"
settings-extensions-permission-network = Connect to { $hosts }
# $ports lists port numbers, such as "53317"; $count is how many there are
settings-extensions-permission-listen = { $count ->
    [one] Take connections from devices on your network, on port { $ports }
   *[other] Take connections from devices on your network, on ports { $ports }
}
settings-extensions-remove = Remove
# $version is the extension's version
settings-extensions-installed = Version { $version }
# $name is the extension's name
settings-extensions-remove-title = Remove { $name }?
settings-extensions-remove-description = It's removed for good, along with its settings.
settings-extensions-custom-color = Custom
settings-extensions-place = Place on the taskbar
settings-extensions-place-before-apps = Left of the apps
settings-extensions-place-after-apps = Right of the apps
settings-extensions-place-beside-tray = Next to the tray
settings-extensions-place-start = At the start of the taskbar
settings-extensions-place-end = At the end of the taskbar
# Shown when the element sits somewhere else, where it was put while editing the taskbar.
settings-extensions-place-elsewhere = Elsewhere

## Windows page

# Title of the dialog with the less used window settings
settings-windows-more = More window settings

## Names luft and the review of changes give settings Customise shows

settings-appearance-style = Style
# Row title for choosing between the light and dark style
settings-appearance-style-light = Light
settings-appearance-style-dark = Dark
settings-appearance-style-auto = Auto
settings-appearance-schedule = Switch to dark automatically
# Choice for the dark style schedule: never switch automatically
settings-appearance-schedule-sunset = Sunset to sunrise
settings-appearance-schedule-custom = Custom
settings-appearance-corners = Corners
settings-appearance-corners-rounded = Rounded
settings-appearance-corners-square = Square
settings-appearance-pure-black = Pure black
settings-appearance-accent = Accent color
# Accent color taken from the wallpaper
settings-appearance-accent-wallpaper = Wallpaper
settings-appearance-accent-white = White
settings-appearance-accent-custom = Custom
settings-color = Color
settings-desktop-icons = Icons on the desktop
settings-desktop-home = Home folder
settings-desktop-trash = Trash
settings-desktop-drives = Drives
settings-desktop-network = Network locations
settings-desktop-arrangement = Arrange
settings-desktop-arrangement-grid = In a grid
settings-desktop-arrangement-free = Freely
settings-desktop-sort = Sort by
settings-desktop-sort-name = Name
settings-desktop-sort-kind = Kind
settings-desktop-sort-modified = Date modified
settings-desktop-size = Icon size
settings-desktop-size-small = Small
settings-desktop-size-medium = Medium
settings-desktop-size-large = Large
settings-appearance-glass-material = Material
settings-appearance-glass-blurs = Glass blurs only the wallpaper
settings-appearance-glass-power-saver = Wallpaper only in power saver
settings-appearance-glass-frost = Frost
# How Start looks: a panel next to the taskbar, or a palette, a search bar in the middle of the screen
settings-gust-look = Look
settings-gust-look-panel = Panel
settings-gust-look-palette = Palette
settings-gust-pin-new-apps = Pin new apps
settings-gust-button = Show the Start button
# Followed by a list of search engines
settings-gust-web = Search the web with
settings-taskbar-shown = Show the taskbar
# Which of the bars at the edges of the screen the settings beside it change
settings-taskbar-bar = Bar
settings-taskbar-bar-top = Top
settings-taskbar-bar-bottom = Bottom
settings-taskbar-bar-left = Left
settings-taskbar-bar-right = Right
# How the taskbar background looks
settings-taskbar-look = Look
settings-taskbar-look-glass = Glass
settings-taskbar-look-gradient = Gradient
settings-taskbar-look-solid = Solid
settings-taskbar-look-transparent = Transparent
settings-taskbar-look-accent = Accent
settings-taskbar-shape = Shape
settings-taskbar-shape-bar = Edge to edge
settings-taskbar-shape-floating = Floating
settings-taskbar-shape-separate = Islands
settings-taskbar-size = Size
# When the bar hides: never, when a window touches it, or always
settings-taskbar-auto-hide = Hide
settings-taskbar-hide-never = Never
settings-taskbar-hide-always = Always
settings-taskbar-hide-windows = When touched
settings-taskbar-show-pinned = Show pinned apps
settings-taskbar-per-workspace = Only list windows on the current workspace
settings-taskbar-badges = Show badges on app icons
settings-taskbar-every-display = Show on every display
settings-taskbar-per-display = Only list windows on the same display

settings-appearance-dark-from = Dark from
settings-appearance-light-from = Light from
settings-appearance-text = Text and fonts
settings-appearance-theme-apps = Match other apps to the wallpaper
settings-appearance-theme-apps-description = Other apps and terminals take on the same colors
settings-appearance-desktop = Desktop
settings-desktop-icons-description = Files in your Desktop folder, drives and places
settings-desktop-shown = Also show
settings-desktop-arrangement-grid-description = Icons line up in columns, in the order you choose
settings-desktop-arrangement-free-description = Icons stay where you drag them, on each display
settings-appearance-glass = Glass
settings-appearance-icons = App icons
settings-appearance-icons-original = Original
settings-appearance-icons-tinted = Tinted
settings-appearance-icons-clear = Clear
settings-appearance-icons-monochrome = Monochrome
settings-appearance-tint = Tint
settings-appearance-tint-description = The first color follows your accent color
settings-appearance-tint-blue = Blue
settings-appearance-tint-teal = Teal
settings-appearance-tint-green = Green
settings-appearance-tint-yellow = Yellow
settings-appearance-tint-orange = Orange
settings-appearance-tint-red = Red
settings-appearance-tint-pink = Pink
settings-appearance-tint-purple = Purple
settings-appearance-tint-slate = Slate
settings-appearance-text-size = Text size
settings-appearance-preview = Desktop preview
settings-taskbar-preview = Taskbar preview
settings-gust-look-pinned-description = Your pinned apps and folders next to the taskbar
settings-gust-look-grid-description = Every app in the middle of the screen, sorted into categories
settings-gust-pin-new-apps-description = Apps you install show up with your pinned apps
settings-gust-button-description = Super opens Start either way
settings-taskbar-hidden = Hidden
settings-taskbar-hidden-description = The clock and status icons stay in a corner, and Super opens Start
settings-taskbar-presets = Layouts
settings-taskbar-preset-classic = Classic
settings-taskbar-preset-centered = Centered dock
settings-taskbar-preset-mac = macOS-like
settings-taskbar-preset-two = Two bars
settings-taskbar-preset-side = Side dock
settings-taskbar-island = Island with { $parts }
settings-taskbar-island-move = Drag to move this island
settings-taskbar-element-gust = Start
settings-taskbar-element-dock = Apps
settings-taskbar-element-tray = Tray
settings-taskbar-element-status = Network, sound and battery
settings-taskbar-element-clock = Clock and notifications
settings-taskbar-size-pixels = { $size } px
settings-taskbar-more = More options
settings-fonts = Fonts
settings-fonts-interface = Interface
settings-fonts-interface-description = Menus, buttons and text across the desktop and apps
settings-fonts-interface-label = Interface font
settings-fonts-monospace = Monospace
settings-fonts-monospace-description = Terminals, code and anything that lines up in columns
settings-fonts-monospace-label = Monospace font
settings-fonts-all-description = Preview the fonts on this computer, use one or remove ones you added
settings-fonts-default = Default
settings-cursors-all = All cursors
settings-cursors-theme = Style
settings-cursors-size = Size
settings-cursors-size-label = Cursor size
settings-cursors-get-more = Get more cursors
settings-cursors-get-more-description = Browse themes shared on GNOME-Look
settings-cursors-folder = Cursors folder
settings-cursors-folder-description = Themes you put in Home › .local › share › icons show up here
settings-cursors-remove-title = Remove { $theme }?
settings-cursors-remove-description = The theme is deleted from your icons folder.
settings-cursors-cancel = Cancel
settings-cursors-remove = Remove
settings-cursors-remove-theme = Remove { $theme }

settings-wallpaper-for = Use wallpaper for
settings-wallpaper-both = Both
settings-wallpaper-choose = Choose a picture…
settings-appearance-wallpaper-position = Wallpaper position. Drag or use the arrow keys to show another part
settings-appearance-wallpaper-drag = Drag to reposition
settings-appearance-wallpaper-video = { $name }, video
settings-appearance-wallpaper-current = Current wallpaper
settings-appearance-wallpaper-empty = Images and videos in the Wallpapers folder in your Pictures show up here.
settings-appearance-wallpaper-add = Add wallpapers
settings-appearance-wallpaper-count = { $count ->
    [one] { $count } wallpaper
   *[other] { $count } wallpapers
}
settings-appearance-wallpaper-folder = Wallpapers folder
settings-appearance-wallpaper-folder-description = Pictures › Wallpapers
settings-appearance-wallpaper-fit-title = Fit
settings-appearance-wallpaper-fit-description = For wallpapers that don’t match the display’s shape
settings-appearance-wallpaper-fill = Fill
settings-appearance-wallpaper-fit = Fit
settings-appearance-wallpaper-center = Center
settings-appearance-wallpaper-stretch = Stretch
settings-appearance-wallpaper-tile = Tile
settings-appearance-wallpaper-span = Span displays
settings-appearance-wallpaper-battery = Play videos on battery
settings-appearance-wallpaper-battery-description = Otherwise video wallpapers pause until you plug in
settings-appearance-wallpaper-shuffle = Shuffle
settings-appearance-wallpaper-shuffle-description = Take turns with the wallpapers in a folder
settings-appearance-wallpaper-shuffle-off = Off
settings-appearance-wallpaper-yours = Your wallpapers
settings-appearance-wallpaper-shuffle-every = Change every
settings-appearance-wallpaper-shuffle-minutes = { $minutes } minutes
settings-appearance-wallpaper-shuffle-hours = { $hours ->
    [one] hour
   *[other] { $hours } hours
}
settings-appearance-wallpaper-shuffle-next = Next wallpaper

settings-themes-applied = { $name } applied
settings-themes-undo = Undo
settings-themes-changed = Changed since applying { $name }
settings-themes-update = Update theme
settings-themes-save-as = Save as theme
settings-themes-save-new = Save as new theme
settings-themes-import = Import
settings-themes-name = Name
settings-themes-cancel = Cancel
settings-themes-save = Save
settings-themes-more = More for { $name }
settings-themes-rename = Rename
settings-themes-duplicate = Duplicate
settings-themes-export = Export
settings-themes-delete = Delete
settings-themes-delete-title = Delete { $name }?
settings-themes-delete-description = This can't be undone.
settings-themes-exported = { $name } exported
settings-themes-from-wallpaper = Make a theme from this wallpaper
settings-themes-added = { $name } added to your themes

settings-themes-install-title = Install { $name }?
settings-themes-install-description = It shows up in your themes, ready to apply.
settings-themes-install = Install

settings-lock-clock = Clock
settings-lock-picture = Picture
settings-lock-widgets = Widgets
settings-lock-layout = Layout
settings-lock-style = Clock style
settings-lock-monument = Monument
settings-lock-centered = Centered
settings-lock-stacked = Stacked
settings-lock-serif = Serif
settings-lock-heavy = Heavy
settings-lock-thin = Thin
settings-lock-size = Size
settings-lock-date = Date
settings-lock-date-above = Above
settings-lock-date-below = Below
settings-lock-color = Clock color
settings-lock-auto = Automatic
settings-lock-custom = Choose color…
settings-lock-material = Glass
settings-lock-frosted = Frosted
settings-lock-fluted = Fluted
settings-lock-clear = Clear
settings-lock-wallpaper = Desktop wallpaper
settings-lock-photo = Choose picture…
settings-lock-folder = Choose folder…
settings-lock-transition = Unlock
settings-lock-fade = Fade
settings-lock-slide = Slide
settings-lock-sign-in = Sign in
settings-lock-top-start = Top left
settings-lock-top-center = Top center
settings-lock-top-end = Top right
settings-lock-middle-start = Middle left
settings-lock-middle-center = Center
settings-lock-bottom-start = Bottom left
settings-lock-bottom-center = Bottom center
settings-lock-analog-clock = Analog clock
settings-lock-digital-clock = Digital clock
settings-lock-world-clocks = World clocks
settings-lock-battery = Battery
settings-lock-weather = Weather
settings-lock-sun-arc = Sunrise and sunset
settings-lock-moon-phase = Moon phase
settings-lock-add = Add widget
settings-lock-add-open = Add widget…
settings-lock-remove = Remove { $widget }
settings-lock-left = Move { $widget } left
settings-lock-right = Move { $widget } right
settings-lock-notifications = Notifications
settings-lock-show-notifications = Show notifications
settings-lock-show-content = Show message content
