## Shared by removing other systems and giving Luft space

disks-close = Close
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

## Removing another system

disks-remove-title = { $phase ->
    [confirm] Remove { $name }?
    [done] { $name } is gone
    [failed] { $name } wasn’t fully removed
   *[working] Removing { $name }
}
disks-remove-deleted-files = These are deleted for good, along with everything on them:
disks-remove-bitlocker = Windows is locked with BitLocker, so Luft can’t read its files. They’re gone once it’s removed.
disks-remove-copy-first = Copy anything you want to keep before you remove it.
disks-remove-open = Open in Rover
disks-remove-action = Remove { $name }
disks-system-step-grow = Giving Luft the space
disks-remove-key = The space right after Luft is free. Enter your password or recovery key to give it to Luft.
disks-remove-free-windows = { $size } is free right after Windows. Give it back to Windows, or make it a partition for your files.
disks-remove-give-back = Give to Windows

## Giving free space to Luft

disks-give-title = Give Luft { $size }?
disks-give-action = Give to Luft
disks-give-refused = Luft can’t take this space
disks-give-grown = Luft grew by { $size }
# $name is the partition between Luft and the free space.
disks-give-move-first = First { $name } moves to the other side of the free space, which copies its { $size }.
disks-give-move-first-keep-on = Keep the computer on and the drive connected until that’s done, or what’s on { $name } can be lost.
disks-give-now = Luft grows into the space right away, while you keep using the computer.
disks-give-moving = Moving the partition next to Luft
disks-give-copied = { $copied } of { $total } copied. Keep the computer on until this is done.
disks-give-key = Enter your password or recovery key to give the space to Luft.
