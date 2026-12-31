## Shared buttons and labels

rover-cancel = Cancel
rover-close = Close
# Opens a file or folder.
rover-open = Open
rover-dismiss = Dismiss
rover-new-folder = New folder
rover-new-file = New file
rover-free-up-space = Free up space
rover-empty-trash = Empty trash
rover-history-undo = Undo
rover-history-redo = Redo
rover-history-undone = Change undone
rover-history-redone = Change redone
rover-history-permissions = Permissions changed

## Cloud drives

rover-cloud-mark-online = Online only, downloads when opened
rover-cloud-mark-local = On this device
rover-cloud-mark-syncing = Syncing
rover-cloud-freeing = Sending changes up before freeing space
rover-cloud-freed = Freed up space
rover-cloud-link-copied = Share link copied
rover-cloud-sign-in-again = Sign in again in Settings
rover-cloud-offline = Offline
rover-cloud-offline-kept = Offline, showing what’s kept on this device
rover-cloud-connecting = Connecting
rover-cloud-not-connected = Not connected

## Google Docs, Sheets and Slides in Google Drive

# Opens a Google document on its website. Docs, Sheets, Slides, Drawings and Forms are product names.
rover-document-open = { $kind ->
    [document] Open in Docs
    [spreadsheet] Open in Sheets
    [presentation] Open in Slides
    [drawing] Open in Drawings
    [form] Open in Forms
   *[other] Open in browser
}
rover-document-save-as = Download as
# What a Google document can be downloaded as. Word, Excel and PowerPoint are product names.
rover-document-format = { $format ->
    [office] { $kind ->
        [spreadsheet] Excel (.xlsx)
        [presentation] PowerPoint (.pptx)
       *[document] Word (.docx)
    }
    [openDocument] { $kind ->
        [spreadsheet] OpenDocument (.ods)
        [presentation] OpenDocument (.odp)
       *[document] OpenDocument (.odt)
    }
    [csv] CSV, first sheet
    [png] PNG image
    [svg] SVG image
   *[pdf] PDF
}
rover-menu-copy-link = Copy link
rover-document-trash = Move to Drive’s trash
# The variable is a document's name.
rover-document-saving = Downloading { $name }
rover-cloud-paused-metered = Syncing paused on a metered connection
rover-cloud-paused-battery = Syncing paused while the battery is low
rover-cloud-syncing-changes = { $count ->
    [one] Syncing { $count } change
   *[other] Syncing { $count } changes
}
# $file and $copy are file names, shown in bold; $provider is a service such as Dropbox.
rover-cloud-conflict = { $file } changed here and in { $provider }. Both are kept; the other is { $copy }.
# Selects the other version of a file.
rover-cloud-conflict-show = Show

## Drives that belong to another account

# $drive is the drive's name, shown in bold; $command is a terminal command, kept as it is. Terminal is Luft's terminal app.
rover-drive-owner-notice = Another account owns { $drive }. Changes may not work.
rover-drive-foreign = The files on { $drive } belong to another account, perhaps from a system that was here before, so you can open them but not change them. To make them yours, run { $command } in Terminal.
rover-drive-foreign-copy = Copy command

## Details pane

rover-details = Details
rover-details-items = { $count ->
    [one] { $count } item
   *[other] { $count } items
}
rover-details-size = Size
# Where a folder is, such as ~/Documents.
rover-details-where = Where
rover-open-with = Open with
rover-open-in-default = Default
rover-open-in-other = Other apps
rover-open-in-none = No other apps found.

## File list

rover-pane-label = File browser
rover-empty-go-back = Go back
rover-empty-go-home = Go home
rover-empty-denied-title = You can’t open this folder
rover-empty-denied-message = You don’t have permission to see what’s inside.
rover-empty-missing-title = This folder isn’t here anymore
rover-empty-missing-message = It may have been moved, renamed or deleted.
rover-empty-locked-title = This folder is encrypted
rover-empty-disconnected-title = Not connected to this server
rover-empty-failed-title = This folder couldn’t be opened
rover-empty-no-matches-title = No matches
rover-empty-clear-search = Clear search
rover-empty-recent-title = Nothing recent yet
rover-empty-folder-title = This folder is empty

## Trash

rover-trash-empty = Trash is empty
rover-trash-location = Trash location
rover-trash-restore = Restore

## Quick Look and previews

# The variable is a file's name.
rover-quicklook-label = Preview of { $name }
# $kind is the kind of item, such as "Folder"; $position and $count say which of the folder's items this is.
rover-quicklook-folder-subtitle = { $kind } · { $position } of { $count }
# $kind is the kind of file, such as "PNG image"; $size is its size; $position and $count say which of the folder's items this is.
rover-quicklook-file-subtitle = { $kind } · { $size } · { $position } of { $count }
rover-preview-source = Show source

## Choosing files for another app

rover-chooser-save-as = Save as
rover-chooser-files = { $count ->
    [one] { $count } file
   *[other] { $count } files
}
rover-chooser-selected = { $count ->
    [one] { $count } selected
   *[other] { $count } selected
}
rover-chooser-pick-folder = Select a folder
rover-chooser-pick-file = Select a file
rover-chooser-save = Save
# Picks the folder the files are saved in.
rover-chooser-select = Select
rover-chooser-filter = Kind of file
# The name a new file gets until one is typed.
rover-chooser-untitled = Untitled
rover-chooser-file-name = File name
# Shown on the Save button in a folder the person can’t change.
rover-chooser-no-save = You can’t save here
# Asked before saving over files that are already there. $name is the file's name when there's one.
rover-chooser-replace-title = { $count ->
    [one] Replace “{ $name }”?
   *[other] Replace { $count } files?
}
# $names lists the files' names.
rover-chooser-replace-description = { $count ->
    [one] A file with this name is already here.
   *[other] { $names } are already here.
}
rover-chooser-replace = Replace

## Right-click menu

rover-menu-show-in-folder = Show in folder
rover-menu-more = More
rover-menu-quick-look = Quick Look
rover-menu-open-in = Open in
rover-menu-open-in-tab = Open in tab
rover-menu-remove-from-sidebar = Remove from sidebar
rover-menu-add-to-sidebar = Add to sidebar
rover-menu-change-icon = Change icon…
rover-menu-keep-on-device = Keep on this device
rover-menu-copy-share-link = Copy share link
rover-menu-open-in-browser = Open in browser
rover-menu-duplicate = Duplicate
rover-menu-copy-paths = { $count ->
    [1] Copy path
   *[other] Copy paths
}
rover-menu-rename = Rename
# Opens a window for renaming several items at once.
rover-menu-rename-several = Rename…
rover-menu-compress = Compress…
rover-menu-extract-here = Extract here
rover-menu-convert = Convert…
rover-menu-print = Print…
rover-menu-open-in-terminal = Open in terminal
rover-menu-explore-space = See what’s using space
rover-menu-properties = Properties
rover-menu-delete-permanently = Delete permanently…
rover-menu-move-to-trash = Move to trash
rover-menu-search-here = Search in this folder
rover-menu-terminal-here = Open terminal here
rover-menu-encrypt = Encrypt…
rover-menu-decrypt = Decrypt
rover-menu-lock = Lock
rover-menu-change-lock = Change password or key…
rover-menu-share-encrypted = Share encrypted…
# Read out for the lock drawn on an encrypted file's or folder's icon.
rover-lock-mark = Encrypted
rover-lock-mark-open = Unlocked

## Copying, moving and deleting

rover-operation-safe-to-eject = Safe to eject
rover-operation-done = { $operation ->
    [copy] Copied
    [move] Moved
    [trash] Moved to trash
    [delete] Deleted
    [compress] Compressed
    [encrypt] Encrypted
    [decrypt] Decrypted
   *[extract] Extracted
}
rover-operation-running = { $operation ->
    [copy] Copying
    [move] Moving
    [trash] Moving to trash
    [delete] Deleting
    [compress] Compressing
    [encrypt] Encrypting
    [decrypt] Decrypting
   *[extract] Extracting
}
rover-operation-finalizing = Finalizing writes
rover-operation-finalizing-unplug = Finalizing writes. Do not unplug yet.
rover-operation-preparing = Preparing
rover-operation-failed = Failed
rover-operation-cancelled = Cancelled
# Sockets and devices, which only work where they are.
rover-operation-left-out = { $count ->
    [one] { $count } special file left out
   *[other] { $count } special files left out
}
rover-operation-items = { $count ->
    [one] { $done } of { $count } item
   *[other] { $done } of { $count } items
}
# $done and $total are sizes, such as "1.2 GB".
rover-operation-bytes = { $done } of { $total }
# $rate is a size, so this reads like "1.2 GB of 4 GB · 80 MB/s".
rover-operation-bytes-rate = { $done } of { $total } · { $rate }/s
# $left is a duration, such as "2 min".
rover-operation-bytes-left = { $done } of { $total } · { $rate }/s · { $left } left
rover-operation-percent = { $percent }%
rover-operation-pause = Pause
rover-operation-resume = Resume

## Status bar

rover-status-items = { $count ->
    [one] { $count } item
   *[other] { $count } items
}
rover-status-selected = { $count ->
    [one] { $selected } of { $count } item selected
   *[other] { $selected } of { $count } items selected
}
# $size is the selected files' total size.
rover-status-selected-size = { $count ->
    [one] { $selected } of { $count } item selected · { $size }
   *[other] { $selected } of { $count } items selected · { $size }
}
# $size is the free space on the drive.
rover-status-free = { $size } free

## Sidebar

rover-place-home = Home
# Recently opened files.
rover-place-recent = Recent
rover-place-trash = Trash
rover-place-open-in-new-tab = Open in new tab
# The variable is the name of a folder hidden from the sidebar, such as "Music".
rover-place-show = Show { $name }
rover-sidebar-drop = Drop to add to the sidebar
rover-cloud-add-account = Add a cloud account
rover-cloud-add-google = Google Drive
# Opens Settings to add another kind of cloud account.
rover-cloud-add-other = Other services…
rover-google-working-title = Connecting to Google Drive
rover-google-browser-description = Your Drive opens here when you’re done.
rover-google-browser-again = Open browser again
# $free and $total are sizes, such as "40 GB".
rover-drive-summary = { $free } free of { $total }
rover-drive-eject = Eject
rover-drive-unmount = Unmount
# The variable is a drive's name.
rover-drive-eject-named = Eject { $name }
# The variable is a drive's name.
rover-drive-unmount-named = Unmount { $name }
rover-drive-manage = Manage drive…
rover-network-disconnect = Disconnect
# The variable is a server's name.
rover-network-disconnect-named = Disconnect { $name }
rover-windows-asleep-title = Windows is still asleep
rover-windows-asleep-description = Its drive is read-only. In Windows, hold Shift while you choose Shut down.
rover-windows-open-read-only = Open read-only
# The variable is a drive's name.
rover-windows-failed = { $name } couldn’t be opened

## Toolbar

rover-toolbar-back = Back
rover-toolbar-forward = Forward
rover-toolbar-parent = Parent folder
rover-path-location = Location
rover-path-matching = Matching folders
rover-path-edit = Edit location
# The whole file system, shown as the first part of a path outside home and drives.
rover-place-computer = Computer
rover-view = View
rover-view-list = List
rover-view-grid = Grid
rover-view-columns = Columns
rover-sort = Sort
rover-sort-name = Name
# When the item was last changed.
rover-sort-modified = Modified
rover-sort-size = Size
rover-sort-kind = Kind
rover-sort-ascending = Ascending
rover-sort-descending = Descending
rover-sort-group-none = Don’t group
rover-sort-group-kind = Group by kind
rover-sort-group-date = Group by date
# A menu for making new folders and files.
rover-new = New
rover-new-tab = New tab
rover-tabs-close = Close tab
rover-more = More
rover-more-show-hidden = Show hidden files
rover-more-icon-size = Icon size
rover-more-go-to-location = Go to location
rover-connect-to-server = Connect to server…
rover-more-refresh = Refresh

## Key names, used to build shortcut labels such as "Ctrl+Shift+N". Use the names printed on keyboards in your language.

rover-key-ctrl = Ctrl
rover-key-alt = Alt
rover-key-shift = Shift
rover-key-delete = Del

## Views

rover-view-files = Files
rover-view-folder-columns = Folder columns
rover-name-field-folder = Folder name
# The name a new folder gets.
rover-default-folder-name = New folder
# The name a new text file gets, before its extension.
rover-default-file-name = New file
rover-list-items = { $count ->
    [one] { $count } item
   *[other] { $count } items
}
rover-list-reset-columns = Reset columns
# The variable is a column's name, such as "Size".
rover-list-resize = Resize { $column }
# A column in Recent that shows where each file is.
rover-list-location = Location
rover-list-deleted = Deleted
rover-cloud-unreachable = Connect to the internet to open this file

## Details of one item

# For a folder: how many items it holds.
rover-details-contains = Contains
rover-details-duration = Duration
rover-details-dimensions = { $width } × { $height }

## Grouping the file list

rover-group-folder = Folders
rover-group-document = Documents
rover-group-image = Images
rover-group-video = Videos
rover-group-audio = Audio
rover-group-code = Text and code
rover-group-archive = Archives
rover-group-package = Apps and packages
rover-group-file = Other
rover-group-today = Today
rover-group-yesterday = Yesterday
rover-group-week = Previous 7 days
rover-group-month = Previous 30 days
rover-group-no-date = No date

## Kinds of files

rover-kind-folder = Folder

## Kinds of servers

# The name of a shared folder on a server; $folder is the folder, $host the server's address.
rover-address-name = { $folder } on { $host }
rover-connect-invalid-address = That doesn’t look like a server address

## Files, connections and previews

rover-create = Create
rover-original-changed = The original changed while it was being copied, so both copies were kept.
rover-apply-mode = Apply
rover-archive-zip = ZIP
rover-archive-tar = Tar + Zstandard
rover-search-more = { $count ->
    [one] First { $count } result
   *[other] First { $count } results
}
rover-paste-into = Paste into folder
rover-filter-folder = Search folder
rover-history-changed = The item changed or moved. It was left untouched.
rover-history-incomplete = Some names couldn’t be restored. Show hidden files to find items starting with .rover-rename-.
rover-vault-settings = Encryption…
rover-vault-actions = Encryption
rover-vault-lock-now = Lock { $name }
rover-vault-recovery-safe = I’ve kept my recovery key
rover-cloud-online-document = Online document
rover-cloud-remove-question = Move { $name } to Drive’s trash?
rover-cloud-try-again = Try again
rover-vault-confirm-recovery = Keep this key somewhere safe before closing.
rover-cloud-remove-several = { $count ->
    [one] Move { $count } item to Drive’s trash?
   *[other] Move { $count } items to Drive’s trash?
}
rover-preview-unavailable = No preview available
rover-preview-previous-page = Previous page
rover-preview-next-page = Next page
