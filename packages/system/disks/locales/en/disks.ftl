## Drives and partitions

# The name of a drive that is a disk image file, when the file's name isn't known
luft-disks-drive-image = Disk image
# A partition or volume named by its label, inside a sentence
luft-disks-volume-label = “{ $label }”
luft-disks-volume-gone = This volume is gone
luft-disks-partition-gone = This partition is gone
# A drive or partition can't be unmounted, because files on it are open
luft-disks-in-use = An app is using it. Close what you have open from it, then try again.
# A partition inside an extended one can't be moved or deleted while a later one is in use. $name is the later one.
luft-disks-later-in-use = “{ $name }” comes after it and is in use. Close what you have open from it, then try again.
# A partition inside an extended one can't be moved or deleted
luft-disks-before-system = It comes before a partition the system is using, so it has to stay where it is
# The drive was changed, but the system still uses the partitions it had before
luft-disks-not-renumbered = The drive is still in use the way it was. Restart the computer before changing it again.

## Mounting at startup

luft-disks-mount-full-path = Use a full folder path, such as /mnt/data
luft-disks-mount-system-folder = The system keeps its own files there. Choose another folder, such as /mnt/data
luft-disks-mount-drive-folder = Choose a folder in /mnt or /media, such as /mnt/data
luft-disks-mount-no-identifier = This volume has no identifier to mount it by

## Resizing

luft-disks-resize-unknown-file-system = Disks can only resize partitions that hold a file system it knows
# $kind is the file system's type, such as ext4 or NTFS
luft-disks-resize-cannot-grow = { $kind } file systems can't grow here
# $kind is the file system's type, such as ext4 or NTFS
luft-disks-resize-cannot-shrink = { $kind } file systems can't shrink here
luft-disks-resize-unrepaired = Its file system has problems that couldn't be repaired
luft-disks-resize-locked = Unlock it before resizing it
luft-disks-resize-in-use = It has to be unmounted to resize, and the system is using it

## Giving Luft more space

# A partition the computer needs to start, at the start of a sentence
luft-disks-luft-part-start = { $part ->
    [esp] The EFI system partition
    [windows-reserved] Windows' reserved partition
   *[windows-recovery] Windows' recovery partition
}
# A partition the computer needs to start, inside a sentence
luft-disks-luft-part = { $part ->
    [esp] the EFI system partition
    [windows-reserved] Windows' reserved partition
   *[windows-recovery] Windows' recovery partition
}
# Joins two partition names in a list
luft-disks-list-two = { $first } and { $second }
# Puts a partition name before the rest of a list
luft-disks-list-more = { $first }, { $rest }
# $parts lists two or more partitions
luft-disks-luft-between-several = { $parts } sit between Luft and this space. Luft can only grow into free space right next to it.
# $part is a partition's name; $system is the operating system it belongs to
luft-disks-luft-between-belongs = { $part } sits between Luft and this space, and it belongs to { $system }, which might not start anymore if it moved. Luft can only grow into free space right next to it.
# $part is a partition's name
luft-disks-luft-between-starts = { $part } sits between Luft and this space, and the computer needs it where it is to start. Luft can only grow into free space right next to it.
# $part is a partition's name
luft-disks-luft-between-in-use = { $part } sits between Luft and this space, and the running system uses it. Luft can only grow into free space right next to it.
# $part is a partition's name
luft-disks-luft-between-extended = { $part } sits between Luft and this space, and it sits inside an extended partition. Luft can only grow into free space right next to it.
# $part is a partition's name; $drive is the drive's name
luft-disks-luft-between-read-only = { $part } sits between Luft and this space, and { $drive } can only be read. Luft can only grow into free space right next to it.
luft-disks-luft-next-gone = The partition next to Luft is gone
luft-disks-luft-space-gone = This free space is gone

## Other systems

luft-disks-system-gone = It's already gone
luft-disks-windows-partition-gone = Windows' partition is gone
luft-disks-windows-check-first = Windows wants to check its drive first. Start Windows once, then give it the space.
