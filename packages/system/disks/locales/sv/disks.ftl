luft-disks-drive-image = Diskavbildning
luft-disks-volume-label = ”{ $label }”
luft-disks-volume-number = Partition { $number }
luft-disks-volume-gone = Volymen finns inte längre
luft-disks-partition-gone = Partitionen finns inte längre
luft-disks-mount-full-path = Ange en fullständig sökväg till en katalog, till exempel /mnt/data
luft-disks-mount-system-folder = Systemet förvarar sina egna filer där. Välj en annan katalog, till exempel /mnt/data
luft-disks-mount-drive-folder = Välj en katalog i /mnt eller /media, till exempel /mnt/data
luft-disks-mount-no-identifier = Volymen saknar identifierare för montering
luft-disks-resize-unknown-file-system = Diskar kan bara ändra storlek på partitioner med filsystem som programmet känner igen
luft-disks-resize-cannot-grow = Filsystem av typen { $kind } kan inte växa här
luft-disks-resize-cannot-shrink = Filsystem av typen { $kind } kan inte krympa här
luft-disks-resize-unrepaired = Filsystemet har problem som inte kunde repareras
luft-disks-resize-in-use = Det måste avmonteras för att storleken ska kunna ändras, och systemet använder det
luft-disks-move-internal-only = Luft flyttas bara till enheter inuti datorn, eftersom starten fungerar tillförlitligare därifrån.
luft-disks-move-read-only = { $drive } kan bara läsas.
luft-disks-move-erase-system = { $system } finns på enheten, så Diskar raderar den inte för Luft. Skapa utrymme bredvid systemet i stället.
luft-disks-move-erase-in-use = { $volume } används, så enheten kan inte raderas just nu.
luft-disks-move-drive-gone = Enheten finns inte längre
luft-disks-move-partition-gone = Partitionen finns inte längre
luft-disks-move-no-space-after = Inget utrymme frigjordes efter den
luft-disks-luft-part-start = { $part ->
    [esp] EFI-systempartitionen
    [windows-reserved] Windows reservpartition
   *[windows-recovery] Windows återställningspartition
}
luft-disks-luft-part = { $part ->
    [esp] EFI-systempartitionen
    [windows-reserved] Windows reservpartition
   *[windows-recovery] Windows återställningspartition
}
luft-disks-list-two = { $first } och { $second }
luft-disks-list-more = { $first }, { $rest }
luft-disks-luft-between-several = { $parts } ligger mellan Luft och det här utrymmet. Luft kan bara växa in i ledigt utrymme direkt intill, så utrymmet kan bara bli en egen partition.
luft-disks-luft-between-belongs = { $part } ligger mellan Luft och det här utrymmet och tillhör { $system }, som kanske inte längre kan starta om partitionen flyttas. Luft kan bara växa in i ledigt utrymme direkt intill, så utrymmet kan bara bli en egen partition.
luft-disks-luft-between-starts = { $part } ligger mellan Luft och det här utrymmet, och datorn behöver partitionen på dess nuvarande plats för att starta. Luft kan bara växa in i ledigt utrymme direkt intill, så utrymmet kan bara bli en egen partition.
luft-disks-luft-between-in-use = { $part } ligger mellan Luft och det här utrymmet och används av det körande systemet. Luft kan bara växa in i ledigt utrymme direkt intill, så utrymmet kan bara bli en egen partition.
luft-disks-luft-between-extended = { $part } ligger mellan Luft och det här utrymmet och finns inuti en utökad partition. Luft kan bara växa in i ledigt utrymme direkt intill, så utrymmet kan bara bli en egen partition.
luft-disks-luft-between-read-only = { $part } ligger mellan Luft och det här utrymmet, och { $drive } kan bara läsas. Luft kan bara växa in i ledigt utrymme direkt intill, så utrymmet kan bara bli en egen partition.
luft-disks-luft-next-gone = Partitionen intill Luft finns inte längre
luft-disks-luft-space-gone = Det lediga utrymmet finns inte längre
luft-disks-system-earlier-luft = Lufts tidigare installation
luft-disks-system-gone = Det finns inte kvar
luft-disks-windows-partition-gone = Windows partition finns inte längre
luft-disks-windows-check-first = Windows vill först kontrollera sin enhet. Starta Windows en gång och ge det sedan utrymmet.
