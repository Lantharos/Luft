

disks-close = Stäng

disks-later = Senare

disks-not-now = Inte nu

disks-restart = Starta om nu

disks-try-again = Försök igen

disks-make-partition = Skapa en partition…

disks-keep-on = Låt datorn vara på tills detta är klart.

disks-admin-needed = Administratörsbehörighet krävs för att fortsätta.

disks-system-part-labelled = { $system }, ”{ $label }”

disks-system-part-reserved = Reserverad för Windows

disks-system-part-recovery = Windows-återställning

disks-system-part-meet-try = Prova Luft, från Meet Luft

disks-system-part-meet-box = Flyttlåda, från Meet Luft

disks-system-part-meet-startup = Meet Lufts start

disks-system-part-earlier-startup = Dess startpartition

disks-system-part-earlier-luft = Lufts tidigare kopia med dess filer

disks-system-startup-files = { $name } och dess startfiler

disks-system-files = Filerna för { $name }

disks-system-summary-old = Sparades när Luft ersatte det · { $size }

disks-system-summary-old-unmeasured = Behölls när Luft ersatte det

disks-system-summary-earlier-luft = Kvar här när Luft flyttades till en annan disk · { $size }

disks-system-summary-startup-only = Bara dess startfiler finns kvar

disks-system-summary-bitlocker = Krypterat med BitLocker · { $size }

disks-system-summary-leftovers = Bara dess reserverade partitioner och återställningspartitioner finns kvar · { $size }

disks-system-summary-partitions =
    { $count ->
        [one] { $size } på { $count } partition
       *[other] { $size } på { $count } partitioner
    }

disks-remove-title =
    { $phase ->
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

disks-system-step-delete-files = Raderar filerna för { $name }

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

disks-give-at-start = Luft växer vid nästa start

disks-give-move-first = Först flyttas { $name } till andra sidan av det lediga utrymmet, vilket innebär att { $size } kopieras.

disks-give-move-first-keep-on = Låt datorn vara på och disken vara ansluten tills detta är klart, annars kan innehållet på { $name } gå förlorat.

disks-give-now = Luft växer in i utrymmet direkt medan du fortsätter använda datorn.

disks-give-moves-then-fills = Luft flyttas till utrymmet efter en omstart.

disks-give-moves-then-grows = Luft flyttas till utrymmet efter en omstart och tar även de { $size } som finns efteråt.

disks-give-copies = Det tar några minuter och du kan fortsätta använda datorn under tiden.

disks-give-copies-size = Att kopiera dess { $size } tar några minuter och du kan fortsätta använda datorn under tiden.

disks-give-plugged-in = Låt den vara ansluten.

disks-give-moving = Flyttar partitionen bredvid Luft

disks-give-copied = { $copied } av { $total } kopierat. Låt datorn vara på tills detta är klart.

disks-give-key = Ange ditt lösenord eller din återställningsnyckel för att ge utrymmet till Luft.

disks-give-working = Tilldelar

disks-give-working-moving = Flyttar

disks-move-title = Flytta Luft till en annan disk

disks-move-to = Flytta Luft till { $drive }

disks-move-loading = Undersöker dina diskar

disks-move-needs = Luft behöver { $size } på den andra disken.

disks-move-copies = Dina filer, appar och inställningar följer med, ungefär { $size } totalt.

disks-move-no-drives = Det finns ingen annan disk i datorn att flytta Luft till.

disks-move-note-shrink = Det går att frigöra utrymme på { $name }

disks-move-note-erase = Kan raderas för Luft

disks-move-note-small = För liten. Luft behöver { $size }

disks-move-where = Var på { $drive }

disks-move-place-free = Använd det lediga utrymmet

disks-move-place-free-note = { $free } ledigt, plats för upp till { $room } för Luft

disks-move-place-shrink = Frigör utrymme på { $name }

disks-move-place-shrink-note = Det krymps för att ge plats och behåller sina filer. Luft kan få upp till { $room }

disks-move-place-shrink-small = Det kan bara frigöra { $room }

disks-move-place-erase = Radera { $drive }

disks-move-place-erase-note = Allt på den raderas och Luft får hela disken

disks-move-space = Utrymme för Luft

disks-move-shrink-first = Först krymps { $name } till { $size }.

disks-move-shrink-files = Dess filer förblir oförändrade.

disks-move-confirm-moves = Luft flyttas till { $drive } nästa gång datorn startar, med { $size } utrymme.

disks-move-confirm-copying = Att kopiera dina filer, appar och inställningar, ungefär { $size }, tar från några minuter till en timme på en full disk.

disks-move-confirm-keep-on = Låt datorn vara på och ansluten till strömmen tills Luft har startat från { $drive }.

disks-move-confirm-encrypted = Den nya kopian krypteras på samma sätt och öppnas med samma återställningsnyckel.

disks-move-confirm-old-copy = Kopian på { $here } fortsätter fungera tills Luft har startat från { $drive }.

disks-move-confirm-old-copy-here = Kopian på den här disken fortsätter fungera tills Luft har startat från { $drive }.

disks-move-confirm-remove = Sedan kan du ta bort den gamla kopian här.

disks-move-action = Flytta Luft

disks-move-preparing = Förbereder

disks-move-erase-title = Radera { $name } för Luft?

disks-move-erase-unreadable = Ingenting på den går att läsa nu och allt som finns kvar försvinner permanent när den raderas.

disks-move-erase-then = Luft får då hela utrymmet på { $size } och flyttas dit nästa gång datorn startar.

disks-move-erase-action = Radera och flytta Luft

disks-move-waiting-title = Luft flyttas vid nästa start

disks-move-waiting = Luft flyttas till { $drive } nästa gång datorn startar.

disks-move-waiting-keep-on = Startskärmen visar hur långt arbetet har kommit. Låt datorn vara på och ansluten till strömmen tills Luft startar därifrån.

disks-move-waiting-partway = Om datorn stängs av mitt i flytten fortsätter Luft där flytten avbröts nästa gång datorn startar.

disks-move-call-off = Avbryt flytten

disks-move-refused-title = Luft kan inte flyttas just nu

disks-move-failed-title = Luft flyttades inte till { $drive }

disks-move-failed = Luft stannade kvar på den ursprungliga disken och tog bort det som hade skapats på { $drive }.

disks-finish-move-title = Slutföra flytten av ”{ $name }”?

disks-finish-move-description = Flytten på { $drive } avbröts. Ingenting har gått förlorat, men det går inte att öppna det som flyttas eller ändra disken förrän flytten är klar.

disks-finish-move-description-unnamed = Flytten på disken avbröts. Ingenting har gått förlorat, men det går inte att öppna det som flyttas eller ändra disken förrän flytten är klar.

disks-finish-move-moving = Flyttar

disks-finish-move-action = Slutför flytten
