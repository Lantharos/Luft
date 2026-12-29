disks-close = Stäng
disks-later = Senare
disks-make-partition = Skapa en partition…
disks-keep-on = Låt datorn vara på tills detta är klart.
disks-admin-needed = Administratörsbehörighet krävs för att fortsätta.
disks-system-part-labelled = { $system }, ”{ $label }”
disks-system-part-reserved = Reserverad för Windows
disks-system-part-recovery = Windows-återställning
disks-system-part-meet-try = Prova Luft, från Meet Luft
disks-system-part-meet-box = Flyttlåda, från Meet Luft
disks-system-part-meet-startup = Meet Lufts start
disks-system-startup-files = { $name } och dess startfiler
disks-system-summary-startup-only = Bara dess startfiler finns kvar
disks-system-summary-bitlocker = Krypterat med BitLocker · { $size }
disks-system-summary-leftovers = Bara dess reserverade partitioner och återställningspartitioner finns kvar · { $size }
disks-system-summary-partitions = { $count ->
    [one] { $size } på { $count } partition
   *[other] { $size } på { $count } partitioner
}
disks-remove-title = { $phase ->
    [confirm] Ta bort { $name }?
    [done] { $name } har tagits bort
    [failed] { $name } kunde inte tas bort helt
   *[working] Tar bort { $name }
}
disks-remove-deleted-files = Dessa raderas permanent tillsammans med allt på dem:
disks-remove-deleted = Detta raderas permanent:
disks-remove-bitlocker = Windows är låst med BitLocker, så Luft kan inte läsa filerna. De försvinner när Windows tas bort.
disks-remove-copy-first = Kopiera först allt du vill behålla.
disks-remove-open = Öppna i Rover
disks-remove-action = Ta bort { $name }
disks-remove-working = Tar bort
disks-system-step-startup = Tar bort systemet från startlistan
disks-system-step-delete = Raderar { $name }
disks-system-step-delete-reserved = Raderar Windows reserverade partition
disks-system-step-delete-recovery = Raderar Windows återställningspartition
disks-system-step-grow = Ger utrymmet till Luft
disks-remove-grown = Luft har vuxit med { $size }.
disks-remove-key = Utrymmet direkt efter Luft är ledigt. Ange ditt lösenord eller din återställningsnyckel för att ge Luft utrymmet.
disks-remove-grow = Ge utrymmet till Luft
disks-remove-given-back = Windows har fått tillbaka sina { $size }.
disks-remove-free-windows = { $size } är ledigt direkt efter Windows. Ge det tillbaka till Windows eller skapa en partition för dina filer.
disks-remove-free = { $size } är ledigt på { $drive }.
disks-remove-free-unnamed = { $size } är ledigt på disken.
disks-remove-free-luft = Ge det till Luft eller skapa en partition för dina filer.
disks-remove-free-partition = Du kan skapa en partition för dina filer.
disks-remove-give-back = Ge till Windows
disks-give-title = Ge Luft { $size }?
disks-give-action = Ge till Luft
disks-give-loading = Undersöker utrymmet bredvid Luft
disks-give-refused = Luft kan inte ta emot det här utrymmet
disks-give-failed = Luft fick inte utrymmet
disks-give-grown = Luft har vuxit med { $size }
disks-give-has = Det har nu { $size }.
disks-give-move-first = Först flyttas { $name } till andra sidan av det lediga utrymmet, vilket innebär att { $size } kopieras.
disks-give-move-first-keep-on = Låt datorn vara på och disken vara ansluten tills detta är klart, annars kan innehållet på { $name } gå förlorat.
disks-give-now = Luft växer in i utrymmet direkt medan du fortsätter använda datorn.
disks-give-moving = Flyttar partitionen bredvid Luft
disks-give-copied = { $copied } av { $total } kopierat. Låt datorn vara på tills detta är klart.
disks-give-key = Ange ditt lösenord eller din återställningsnyckel för att ge utrymmet till Luft.
disks-give-working = Tilldelar
disks-give-working-moving = Flyttar
