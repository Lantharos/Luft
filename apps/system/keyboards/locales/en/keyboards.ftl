## Sidebar and welcome

keyboards-sidebar-layouts = Layouts
keyboards-sidebar-methods = Input methods
keyboards-new-layout = New layout
keyboards-new-method = New input method
keyboards-welcome = Type the way you want
keyboards-welcome-layout = Make a layout…
keyboards-welcome-method = Make an input method…

## Shared by both editors

keyboards-tabs = What to edit
keyboards-tab-settings = Settings
keyboards-undo = Undo
keyboards-redo = Redo
keyboards-more = More
keyboards-name = Name
# A layout's or input method's short name, shown in the top bar.
keyboards-short-name = Short name
keyboards-language = Language
keyboards-cancel = Cancel
keyboards-create = Create
keyboards-import-file = Import a file…
keyboards-remove = Remove
keyboards-search = Search
keyboards-no-matches = No matches
keyboards-in-sources = In your input sources
keyboards-add-to-sources = Add to input sources
# Shown after a file was exported.
keyboards-saved = Saved
keyboards-delete = { $kind ->
    [layout] Delete layout
   *[method] Delete input method
}
keyboards-delete-title = { $kind ->
    [layout] Delete this layout?
   *[method] Delete this input method?
}
keyboards-delete-description = It's removed from your input sources too.
keyboards-delete-confirm = Delete

## New layout

keyboards-new-layout-start-from = Start from
keyboards-new-layout-search = Search layouts
# The name a new layout gets; the variable is the name of the layout it starts from.
keyboards-new-layout-default-name = { $name } (custom)

## New input method

keyboards-new-method-placeholder = My input method

## Layout editor

keyboards-layout-tab-keys = Keys
keyboards-layout-tab-dead = Dead keys
keyboards-layout-export-symbols = Export layout file…
keyboards-layout-export-keymap = Export as a complete keymap…
keyboards-layout-export-compose = Export dead keys as a Compose file…
keyboards-layout-export-klc = Export for Windows…
# A keyboard shape; the variable is ANSI, ISO or JIS.
keyboards-shape = { $shape } keyboard
keyboards-keyboard = Keyboard
keyboards-layer = Level shown on the keys
keyboards-layer-all = All
keyboards-issues = Worth a look
keyboards-inspector-label = What the key types
# The variable is the name of the dead key on this level.
keyboards-inspector-edit = Edit { $name }
keyboards-inspector-edit-dead = Edit dead key
# The variable is the dead key's name.
keyboards-placing = Pick a key for { $name }
keyboards-try-layout = Try the layout
keyboards-try-layout-placeholder = Type to try the layout

## Levels of a key

keyboards-level-alone = Alone
keyboards-level-shift = With Shift
keyboards-level-altgr = With AltGr
keyboards-level-shift-altgr = With Shift and AltGr
keyboards-level-short-alone = Alone
keyboards-level-short-shift = Shift
keyboards-level-short-altgr = AltGr
keyboards-level-short-shift-altgr = Shift AltGr
# A level of a key and what it types, such as "With Shift: Latin capital letter A".
keyboards-level-described = { $level }: { $name }

## Key names

keyboards-key-ctrl = Ctrl
keyboards-key-super = Super
keyboards-key-alt = Alt
keyboards-key-altgr = AltGr
keyboards-key-menu = Menu
# Backspace on a small key.
keyboards-key-back = Back
keyboards-key-backspace = Backspace
keyboards-key-tab = Tab
keyboards-key-enter = Enter
keyboards-key-caps-lock = Caps Lock
keyboards-key-shift = Shift
keyboards-key-space = Space
keyboards-key-escape = Escape
keyboards-key-compose = Compose
keyboards-key-left-alt = Left Alt
keyboards-key-right-alt = Right Alt
keyboards-key-right-ctrl = Right Ctrl
keyboards-key-right-super = Right Super
keyboards-key-scroll-lock = Scroll Lock
keyboards-key-print-screen = Print Screen
keyboards-key-shift-lock = Shift Lock

## What a key types

keyboards-character-small = Latin small letter { $letter }
keyboards-character-capital = Latin capital letter { $letter }
keyboards-character-digit = { $digit ->
    [0] Digit zero
    [1] Digit one
    [2] Digit two
    [3] Digit three
    [4] Digit four
    [5] Digit five
    [6] Digit six
    [7] Digit seven
    [8] Digit eight
   *[9] Digit nine
}
# The variable is the name given to the dead key in this layout.
keyboards-symbol-dead-own = { $name } dead key
# The variable is a standard dead key's name, such as Acute.
keyboards-symbol-dead-standard = Dead key, { $name }
keyboards-symbol-compose = Starts a compose sequence
keyboards-symbol-nothing = Nothing

## Choosing a character

keyboards-picker = Choose a character
keyboards-picker-search = Search characters
keyboards-picker-own-dead = Your dead keys
keyboards-picker-standard-dead = Standard dead keys
keyboards-picker-compose = Compose key
# The variable is a key's name in the keyboard system, such as BackSpace.
keyboards-picker-named = The { $keysym } key

## Dead keys

keyboards-dead-new = New dead key
keyboards-results-empty = No results yet
keyboards-dead-standard-heading = Standard
keyboards-dead-has-problems = Has results to look at
keyboards-dead-edit-details = Edit details
keyboards-dead-details = Details of { $name }
# The character the dead key shows on its key.
keyboards-dead-symbol = On the key
# What the dead key types when Space follows it.
keyboards-dead-spacing = With Space
keyboards-dead-place = Put on a key
keyboards-dead-place-again = Put on another key
keyboards-dead-add-capitals = Add capitals
keyboards-dead-remove = Remove dead key
keyboards-dead-copy = Make an editable copy
keyboards-dead-unplaced = Not on a key yet
# One place a dead key is on. Several are joined into a list, and the first letter of the list is capitalized.
keyboards-dead-where = { $level ->
    [1] with Shift on the { $key } key
    [2] with AltGr on the { $key } key
    [3] with Shift and AltGr on the { $key } key
   *[0] on the { $key } key
}
# The name a new dead key gets.
keyboards-dead-default-name = Dead key { $number }
keyboards-dead-capitals-added = { $count ->
    [one] Added { $count } capital letter
   *[other] Added { $count } capital letters
}
keyboards-dead-capitals-none = Every letter already has its capital
keyboards-try-dead = Try { $name }
keyboards-try-dead-placeholder = Type to try { $name }
# A standard dead key's name; $spelled is the name spelled out from the keyboard system's own name, for dead keys not listed here.
keyboards-dead-standard = { $keysym ->
    [dead_acute] Acute
    [dead_grave] Grave
    [dead_circumflex] Circumflex
    [dead_tilde] Tilde
    [dead_diaeresis] Diaeresis
    [dead_abovering] Ring above
    [dead_cedilla] Cedilla
    [dead_caron] Caron
    [dead_macron] Macron
    [dead_breve] Breve
    [dead_abovedot] Dot above
    [dead_doubleacute] Double acute
    [dead_ogonek] Ogonek
    [dead_belowdot] Dot below
    [dead_hook] Hook
    [dead_horn] Horn
    [dead_stroke] Stroke
    [dead_belowcomma] Comma below
    [dead_belowmacron] Macron below
    [dead_belowring] Ring below
    [dead_belowcircumflex] Circumflex below
    [dead_belowtilde] Tilde below
    [dead_belowbreve] Breve below
    [dead_belowdiaeresis] Diaeresis below
    [dead_invertedbreve] Inverted breve
    [dead_doublegrave] Double grave
    [dead_abovecomma] Comma above
    [dead_abovereversedcomma] Reversed comma above
    [dead_iota] Iota
    [dead_currency] Currency
    [dead_greek] Greek
    [dead_voiced_sound] Voiced sound
   *[other] { $spelled }
}

## Results of a dead key

# The key typed after the dead key.
keyboards-pair-key = Key
# What the dead key and that key make together.
keyboards-pair-makes = Makes
keyboards-pair-options = Options
keyboards-pair-search = Search results
keyboards-pair-add = Add a result
# The variable is another dead key's name.
keyboards-pair-leads-into = Leads into { $name }
keyboards-pair-lead-into = Lead into { $name }
keyboards-pair-make-text = Make text instead
keyboards-pair-no-key = Type the key that comes after the dead key
keyboards-pair-one-key = Only one key can follow a dead key
keyboards-pair-repeated = { $key } already has a result
keyboards-pair-no-result = Type what it makes
keyboards-pair-untypeable = No key types { $key }

## Things worth a look

keyboards-issue-unplaced = { $name } isn't on a key yet
keyboards-issue-loop = { $name } leads back to itself
keyboards-issue-pairs = { $count ->
    [one] { $name } has a result to look at
   *[other] { $name } has { $count } results to look at
}
keyboards-issue-silent = { $count ->
    [one] A key types nothing
   *[other] { $count } keys type nothing
}
# The variable is a character typed by several keys.
keyboards-issue-repeated = { $character } is on { $count } keys
# The variable is a key's name, such as Right Alt.
keyboards-issue-shared = AltGr and Compose are both on { $key }

## Layout settings

keyboards-settings-either-alt = Either Alt
keyboards-settings-none = None
keyboards-settings-swap-escape = Swapped with Escape
keyboards-settings-nothing = Nothing
# Caps Lock is taken by another key's job; the variable is Compose or AltGr.
keyboards-settings-works-as = Works as { $key }
# The system layout this one was made from.
keyboards-settings-starts-from = Starts from

## Input method editor

keyboards-method-tab-rules = Replacements
keyboards-method-tab-words = Words
keyboards-method-tab-sequences = Sequences
keyboards-method-export = Export input method…
keyboards-method-rules-add = Add replacement
keyboards-method-rules-empty = No replacements yet
keyboards-method-words-add = Add word
keyboards-method-words-empty = No words yet
keyboards-method-sequences-add = Add sequence
keyboards-method-sequences-empty = No sequences yet
keyboards-method-sequence-key = Sequence key
keyboards-method-page-size = Choices shown at once
keyboards-method-learn = Learn from your choices
keyboards-entry-keys = You type
keyboards-entry-text = You get
keyboards-entry-after = Only after
keyboards-entry-anywhere = Anywhere
keyboards-entry-repeated = Same keys as another entry, only the last one is used
keyboards-try-method = Try the input method
keyboards-try-method-placeholder = Type to try
keyboards-try-candidates = Candidates
# Which choices are shown out of all of them, such as 1–9 of 24.
keyboards-try-candidates-page = { $first }–{ $last } of { $total }

## Viewing a layout

keyboards-view-edit = Edit
keyboards-view-copy = Make a copy to edit…

## Typing to try

keyboards-try-clear = Clear

## Keys that do something else

keyboards-altgr-is-on = AltGr is on
keyboards-place-ralt = Right Alt
keyboards-place-lalt = Left Alt
keyboards-place-alt = Either Alt
keyboards-place-rctrl = Right Ctrl
keyboards-place-menu = Menu
keyboards-place-rwin = Right Super
keyboards-place-caps = Caps Lock
keyboards-job-altgr = AltGr
keyboards-job-compose = Compose
keyboards-job-capslock = Caps Lock
keyboards-job-shiftlock = Shift Lock
keyboards-job-escape = Escape
keyboards-job-swapescape = Swap with Escape
keyboards-job-backspace = Backspace
keyboards-job-ctrl = Ctrl
keyboards-job-none = Nothing
keyboards-job-nothing = Off
keyboards-own-CAPS = Caps Lock
keyboards-own-RALT = Alt
keyboards-own-LALT = Alt
keyboards-own-RCTL = Ctrl
keyboards-own-RWIN = Super
keyboards-own-COMP = Menu
keyboards-own-SCLK = Scroll Lock
keyboards-own-PRSC = Print Screen
keyboards-key-print = Print
keyboards-key-scroll = Scroll
keyboards-details = Details…
keyboards-details-title = Details
keyboards-export = Export
keyboards-remove-from-sources = Remove from input sources
# A dead key and the keys that type it, such as "Grave, AltGr + `".
keyboards-dead-typed = { $name }, { $keys }
keyboards-dead-all = All results
keyboards-sequences-after = Start with
