## Commands, shown in the command palette and elsewhere

draft-command-new-file = New file
draft-command-open-file = Open file…
draft-command-open-folder = Open folder…
draft-command-close-folder = Close folder
draft-command-save = Save
draft-command-save-as = Save as…
draft-command-save-all = Save all
draft-command-revert = Revert to saved
draft-command-close-tab = Close tab
draft-command-close-other-tabs = Close other tabs
draft-command-next-tab = Next tab
draft-command-previous-tab = Previous tab
draft-command-go-to-file = Go to file…
draft-command-show-commands = Show all commands…
draft-command-go-to-line = Go to line…
draft-command-find = Find…
# Opens the search bar with the field for replacing found text
draft-command-replace = Replace…
draft-command-select-matches = Select all occurrences
draft-command-toggle-comment = Toggle comment
draft-command-trim-whitespace = Trim trailing whitespace
draft-command-toggle-sidebar = Toggle sidebar
draft-command-toggle-wrap = Toggle word wrap
draft-command-toggle-preview = Toggle Markdown preview
draft-command-larger-text = Larger text
draft-command-smaller-text = Smaller text
draft-command-reset-text-size = Reset text size
# "Language" is the programming or markup language of the file, such as Python or Markdown
draft-command-change-language = Change language…
draft-command-change-encoding = Change encoding…
draft-command-change-indentation = Change indentation…
draft-command-change-line-endings = Change line endings…
# Also in the menu of a tab
draft-command-reveal = Reveal in sidebar
# Also in the menu of a tab and of a file. Rover is Luft's file manager.
draft-command-show-in-rover = Show in Rover
# Also in the menu of a tab and of a file in the sidebar
draft-command-copy-path = Copy path

## Key names in shortcuts such as Ctrl+Shift+P. Use the names printed on keyboards in your language.

draft-key-alt = Alt
draft-key-shift = Shift
draft-key-tab = Tab

## Tabs

# Accessible name of the row of tabs
draft-tabs = Open files
# A tab without a file yet, and the button that opens one
draft-tab-new = New tab
# $name is the file's name
draft-tab-close = Close { $name }
draft-untitled = Untitled
# $number counts the untitled files open, from 2 up
draft-untitled-numbered = Untitled { $number }

## Menus of a tab and of a file or folder

draft-menu-close = Close
draft-menu-close-others = Close others
draft-menu-open = Open
draft-menu-open-as-folder = Open as folder
# Takes a file or folder off the recent ones
draft-recent-forget = Remove from recents

## Sidebar with the files of a folder

draft-sidebar-hide = Hide sidebar
draft-sidebar-show = Show sidebar
draft-sidebar-go-to-file = Go to file
draft-sidebar-collapse = Collapse folders

## How a Markdown file is shown

draft-view = View
# The text, to write in it
draft-view-write = Write
# The text beside the way it reads
draft-view-both = Side by side
# The way it reads, with headings and lists
draft-view-read = Read

## What a file is written in, in the corner of the page

draft-status-cursors = { $count ->
    [one] { $count } cursor
   *[other] { $count } cursors
}
# $count is how many characters are selected
draft-status-selected = { $count ->
    [one] { $count } selected
   *[other] { $count } selected
}
# The programming or markup language of the file
draft-language = Language
# The file isn't in any programming or markup language
draft-plain-text = Plain text
draft-encoding = Encoding
# What the Tab key puts in
draft-indent = Indent
draft-indent-tabs = Tabs
draft-indent-spaces = Spaces
# How many columns wide the indent is
draft-indent-width = Width
draft-line-ends = Line endings
# Where LF line endings are used
draft-line-endings-lf = Linux and macOS
# Where CRLF line endings are used
draft-line-endings-crlf = Windows
# Breaks long lines so they fit
draft-wrap = Wrap lines

## Preferences

draft-preferences = Preferences
draft-text-size = Text size
# What new files are indented with: tabs or spaces
draft-new-indent = Indent of new files

## Closing files with unsaved changes

draft-close-title = Save changes to “{ $name }”?
draft-close-title-files = { $count ->
    [one] Save changes to { $count } file?
   *[other] Save changes to { $count } files?
}
draft-close-description = Your changes will be lost if you don’t save them.
draft-close-discard = Don’t save
draft-close-cancel = Cancel
draft-close-save = Save

## Bar above a file that changed on disk

draft-disk-changed = This file changed on disk while you were editing it.
draft-disk-keep = Keep mine
draft-disk-reload = Reload
draft-disk-deleted = This file was deleted or moved.
draft-disk-save-again = Save it again

## Find and replace

# Placeholder and accessible name of the search field
draft-search-find = Find
# Placeholder and accessible name of the field for the replacement text
draft-search-replacement = Replace with
# Button that replaces the next match
draft-search-replace = Replace
draft-search-replace-all = Replace all
draft-search-match-case = Match case
draft-search-whole-word = Whole word
draft-search-regex = Regular expression
draft-search-previous = Previous match
draft-search-next = Next match
draft-search-close = Close
# The search text isn't a valid regular expression
draft-search-invalid = Invalid pattern
draft-search-none = No results
# $current is the number of the selected match, $total how many there are
draft-search-current = { $current } of { $total }
# Shown while the matches are being counted; $count is how many were found so far
draft-search-at-least = { $count }+

## Command palette

draft-palette-nothing = Nothing matches
draft-line-prompt = Type a line number from 1 to { $lines }
draft-line-go = Go to line { $line }
draft-line-go-column = Go to line { $line }, column { $column }

## Choosing the language, encoding, line endings and indentation

draft-pick-language = Choose a language
draft-pick-encoding = Choose an encoding
draft-pick-line-endings = Choose line endings
draft-pick-indentation = Choose indentation
# $encoding is the name of a text encoding, such as UTF-8
draft-encoding-save = Save as { $encoding }
draft-encoding-reopen = Reopen as { $encoding }
# $width is how many columns wide a tab is
draft-indentation-tabs = { $width ->
    [one] Tabs, { $width } wide
   *[other] Tabs, { $width } wide
}
draft-indentation-spaces = { $count ->
    [one] { $count } space
   *[other] { $count } spaces
}
draft-indentation-detect = Detect from content

## Text encodings. $code is the encoding's own name, such as Windows 1252.

draft-encoding-western = Western ({ $code })
draft-encoding-central-european = Central European ({ $code })
draft-encoding-cyrillic = Cyrillic ({ $code })
draft-encoding-greek = Greek ({ $code })
draft-encoding-turkish = Turkish ({ $code })
draft-encoding-hebrew = Hebrew ({ $code })
draft-encoding-arabic = Arabic ({ $code })
draft-encoding-baltic = Baltic ({ $code })
draft-encoding-vietnamese = Vietnamese ({ $code })
draft-encoding-japanese = Japanese ({ $code })
draft-encoding-chinese-simplified = Chinese Simplified ({ $code })
draft-encoding-chinese-traditional = Chinese Traditional ({ $code })
draft-encoding-korean = Korean ({ $code })
