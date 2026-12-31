## Files and folders

rover-files-file-exists = File already exists: { $path }
rover-files-folder-exists = Folder already exists: { $path }
rover-files-name-taken = An item with that name already exists
# The variable is a file or folder's name, or its whole path.
rover-files-already-exists = { $name } already exists
rover-files-invalid-file-name = Invalid file name
rover-files-invalid-source = Invalid source path

## Printing

rover-print-read-error = Rover couldn’t read “{ $name }” for printing.
rover-print-prepare-error = Rover couldn’t prepare these files for printing.
rover-print-pages-error = The selected pages aren’t in the document.
rover-print-portal-error = The print dialog couldn’t open.
rover-print-submit-error = The document couldn’t be sent to the printer.

## Copying, moving and deleting

rover-operations-cancelled = Operation cancelled
rover-operations-answered = This question was already answered
rover-operations-finished = The operation has already finished
rover-operations-already-here = These items are already in this folder
rover-operations-not-folder = Destination must be a folder
rover-operations-inside-itself = A folder cannot be placed inside itself
# Something in the original was saved, added or skipped during a move to another drive.
rover-operations-original-kept = “{ $name }” changed while it was moving, so the original stays too
rover-operations-contains-it = { $path } can't replace a folder that contains it
# The variables are sizes, such as "1.5 GB".
rover-operations-no-space = Not enough space on { $drive }: need { $needed }, available { $available }
rover-operations-no-space-here = Not enough space on destination: need { $needed }, available { $available }
rover-operations-invalid-destination = Destination path contains an invalid byte
rover-operations-free-space-unknown = Could not read destination free space
# Why the computer is kept from sleeping or shutting down.
rover-operations-keep-awake = Files are still being copied, moved or deleted

## Sizes

rover-size-bytes = { $count ->
    [one] { $count } byte
   *[other] { $count } bytes
}
rover-size-kilobytes = { $size } kB
rover-size-megabytes = { $size } MB
rover-size-gigabytes = { $size } GB
rover-size-terabytes = { $size } TB
rover-size-petabytes = { $size } PB

## Undo and redo
# Shown after a change and as what Undo or Redo just did. A count of exactly 1 names the item instead.

rover-history-created = Created “{ $name }”
rover-history-restored = { $count ->
    [one] Restored { $count } item
   *[other] Restored { $count } items
}
rover-history-renamed = Renamed “{ $from }” to “{ $to }”
rover-history-renamed-many = { $count ->
    [one] Renamed { $count } item
   *[other] Renamed { $count } items
}

## Trash

rover-trash-cloud = Cloud drives have no trash
rover-trash-invalid-item = Invalid trash item: { $item }
rover-trash-outside = Trash item is outside known trash locations: { $item }
rover-trash-origin-unknown = Could not find where { $path } came from
rover-trash-home-missing = Could not find the home trash
rover-trash-failed = This item couldn't be moved to the trash
rover-trash-impossible = This item can't be moved to the trash

## Archives

## Details and apps

rover-look-unsupported = This drive can’t keep folder icons
rover-look-not-owner = Only the folder’s owner can change its icon
rover-look-read-only = This drive is read-only
rover-apps-missing = This app is no longer installed
rover-apps-converter-missing = Convertible is no longer installed
rover-apps-no-default = This kind of file can't have a default app

## Projects

## Drives

# The name of the drive Luft runs from, in the sidebar.
rover-drives-system = System
rover-drives-home = Home
# The second variable is what the tools that tried said went wrong.
# The first variable is a program, the second how it ended.
rover-drives-no-disks = Disks isn't installed
rover-drives-not-drive = That isn't a drive

## Network and devices

rover-network-untrusted = Unlock your iPhone and tap Trust

## Search, terminal and file choosers

rover-terminal-no-folder = This folder can't be opened in a terminal
rover-terminal-missing = Terminal isn't installed
rover-terminal-failed = Terminal couldn't start: { $error }

## Encrypting files and folders

rover-encryption-needs-a-way = Choose a password or add a security key
rover-encryption-wrong-password = That password doesn't open it
rover-encryption-wrong-recovery-key = That recovery key doesn't open it
rover-encryption-not-recovery-key = That isn't a recovery key
rover-encryption-not-yours = This wasn't encrypted for you
rover-encryption-damaged = This file is damaged or was changed
rover-encryption-too-slow = This file asks for more work to open than Rover allows
rover-encryption-check-failed = The encrypted copy didn't check out, so nothing was changed
rover-encryption-not-luft = Changes to this file can't be saved encrypted
rover-encryption-not-a-key = That isn't an age public key
rover-encryption-share-title = Save encrypted copy
rover-encryption-share-nowhere = The copy can't be saved there
rover-encryption-not-plain-file = Only files with one name can be encrypted, not links
rover-encryption-identity-damaged = Your encryption key in the keyring is damaged
rover-encryption-unsaved = Changes to “{ $name }” aren't saved
rover-encryption-unsaved-open = { $reason }. Save it again once that's sorted out.
rover-encryption-unsaved-closed = { $reason }. Rover keeps them until you sign out, and tries again when you open an encrypted file.
rover-encryption-beside = “{ $name }” couldn't take your changes
rover-encryption-beside-where = They're next to it in “{ $copy }”.
# Heading of a saved or printed recovery key
rover-recovery-title = Recovery key
# Below the heading: what the key opens
rover-recovery-subject = For encrypted files
# Below the key
rover-recovery-explanation = This key opens what you encrypted when every password and security key is lost.
# Title of the file chooser
rover-recovery-save = Save recovery key
rover-recovery-not-saved = The recovery key couldn’t be saved
rover-recovery-not-printed = The recovery key couldn’t be printed
# The file name a recovery key is saved under.
rover-recovery-file-name = Encrypted files recovery key.txt

## Security keys

rover-key-none = Plug in a security key that opens this
rover-key-needs-pin = Enter your security key's PIN
rover-key-wrong-pin = That PIN isn't right
rover-key-blocked = This security key is locked after too many wrong PINs
rover-key-pin-too-simple = Choose a longer PIN
rover-key-timed-out = The security key wasn't touched in time
rover-key-failed = The security key didn't answer
rover-key-add-again = Add the security key again

## Vaults

rover-vault-missing-gocryptfs = Encrypted folders need gocryptfs
rover-vault-damaged = This vault is damaged
rover-vault-in-the-way = Something else already has this folder's name
rover-vault-failed = The vault couldn't be opened or locked
rover-vault-unusual-contents = This folder holds a drive, device or pipe, which can't go into a vault

rover-chooser-confined = Only your Documents folder can be opened here.
rover-managed = Your organization doesn't let this account browse files.
