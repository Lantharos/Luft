## Shared by removing other systems and giving Luft space

disks-close = Close
disks-later = Later
disks-make-partition = Make a partition…
disks-keep-on = Keep the computer on until this is done.
disks-admin-needed = Administrator rights are needed to continue.

## Other systems

# A Windows or Linux partition with its own name, such as "Windows, “Data”".
disks-system-part-labelled = { $system }, “{ $label }”
disks-system-part-reserved = Reserved for Windows
disks-system-part-recovery = Windows recovery
disks-system-part-meet-try = Try Luft, from Meet Luft
disks-system-part-meet-box = Moving box, from Meet Luft
disks-system-part-meet-startup = Meet Luft’s startup
# $name is a startup entry, such as "Windows Boot Manager".
disks-system-startup-files = { $name } and its startup files
disks-system-summary-startup-only = Only its startup files are left
disks-system-summary-bitlocker = Encrypted with BitLocker · { $size }
disks-system-summary-leftovers = Only its reserved and recovery partitions are left · { $size }
disks-system-summary-partitions = { $count ->
    [one] { $size } on { $count } partition
   *[other] { $size } on { $count } partitions
}

## Removing another system

disks-remove-title = { $phase ->
    [confirm] Remove { $name }?
    [done] { $name } is gone
    [failed] { $name } wasn’t fully removed
   *[working] Removing { $name }
}
disks-remove-deleted-files = These are deleted for good, along with everything on them:
disks-remove-deleted = This is deleted for good:
disks-remove-bitlocker = Windows is locked with BitLocker, so Luft can’t read its files. They’re gone once it’s removed.
disks-remove-copy-first = Copy anything you want to keep before you remove it.
disks-remove-open = Open in Rover
disks-remove-action = Remove { $name }
disks-remove-working = Removing
disks-system-step-startup = Taking it out of the startup list
disks-system-step-delete = Deleting { $name }
disks-system-step-delete-reserved = Deleting Windows’ reserved partition
disks-system-step-delete-recovery = Deleting Windows’ recovery partition
disks-system-step-grow = Giving Luft the space
disks-remove-grown = Luft grew by { $size }.
disks-remove-key = The space right after Luft is free. Enter your password or recovery key to give it to Luft.
disks-remove-grow = Give Luft the space
disks-remove-given-back = Windows has its { $size } back.
disks-remove-free-windows = { $size } is free right after Windows. Give it back to Windows, or make it a partition for your files.
disks-remove-free = { $size } is free on { $drive }.
disks-remove-free-unnamed = { $size } is free on the drive.
disks-remove-free-luft = Give it to Luft, or make it a partition for your files.
disks-remove-free-partition = You can make it a partition for your files.
disks-remove-give-back = Give to Windows

## Giving free space to Luft

disks-give-title = Give Luft { $size }?
disks-give-action = Give to Luft
disks-give-loading = Looking at the space next to Luft
disks-give-refused = Luft can’t take this space
disks-give-failed = Luft didn’t get the space
disks-give-grown = Luft grew by { $size }
disks-give-has = It has { $size } now.
# $name is the partition between Luft and the free space.
disks-give-move-first = First { $name } moves to the other side of the free space, which copies its { $size }.
disks-give-move-first-keep-on = Keep the computer on and the drive connected until that’s done, or what’s on { $name } can be lost.
disks-give-now = Luft grows into the space right away, while you keep using the computer.
disks-give-moving = Moving the partition next to Luft
disks-give-copied = { $copied } of { $total } copied. Keep the computer on until this is done.
disks-give-key = Enter your password or recovery key to give the space to Luft.
disks-give-working = Giving
disks-give-working-moving = Moving
