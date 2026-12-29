

disks-editor-keep-editing = Fortsätt redigera

disks-editor-undo = Ångra

disks-editor-apply = Verkställ

disks-editor-changes =
    { $count ->
        [one] { $count } ändring
       *[other] { $count } ändringar
    }

disks-editor-planned = Planerade ändringar

disks-editor-layout = Partitioner och ledigt utrymme

disks-editor-no-filesystem = Inget filsystem

disks-editor-new-partition = Ny partition

disks-editor-new-partition-button = Ny partition

disks-editor-table-full = Enhetens partitionstabell har inte plats för ytterligare en partition.

disks-editor-mbr-full = En MBR-partitionstabell rymmer högst fyra partitioner.

disks-editor-new = Ny

disks-editor-locked = Låst

disks-editor-delete = Ta bort

disks-editor-size = Storlek

disks-editor-exact = Exakt…
    .tooltip = Exakta storlekar och utrymme runt partitionen, i MiB

disks-editor-exact-title = Exakt storlek för { $name }

disks-editor-free-before = Ledigt före

disks-editor-free-before-label = Ledigt utrymme före

disks-editor-free-after = Ledigt efter

disks-editor-free-after-label = Ledigt utrymme efter

disks-editor-size-exact = { $label } i MiB

disks-editor-size-unit = MiB

disks-editor-size-fixed = Förblir { $size }

disks-editor-size-range = { $min } till { $max }

disks-editor-format = Formatera

disks-editor-keep = Behåll innehållet

disks-editor-erase-as = Radera och formatera som { $filesystem }

disks-editor-name = Namn

disks-editor-name-limit =
    { $limit ->
        [one] Högst { $limit } tecken
       *[other] Högst { $limit } tecken
    }

disks-editor-settings = Partitionsinställningar

disks-editor-settings-type = Typ

disks-editor-settings-type-label = Partitionstyp

disks-editor-settings-name = Namn i tabellen

disks-editor-settings-name-label = Partitionsnamn

disks-editor-settings-name-none = Inget

disks-editor-note-system-moves = Det körande systemet använder partitionen. Den växer eller krymper vid slutet direkt och flyttas till det lediga utrymmet framför den nästa gång datorn startar.

disks-editor-note-system-in-place = Det körande systemet använder partitionen, så den kan bara växa eller krympa på sin nuvarande plats.

disks-editor-note-system-fixed = Det körande systemet använder partitionen, så den kan inte ändras medan systemet körs.

disks-editor-note-logical = Den ligger inuti en utökad partition och stannar därför där den är.

disks-editor-note-encrypted = Krypterade partitioner behåller sin storlek. En partition som flyttas förblir krypterad.

disks-editor-note-mount = Montera den för att se hur mycket den kan krympas.

disks-editor-note-unknown-contents = Diskar kan bara flytta innehållet, inte ändra dess storlek.

disks-editor-note-unmounts = Den avmonteras vid behov medan den ändras.

disks-plan-move-system = Flytta ”{ $name }” till de { $room } som är lediga framför den nästa gång datorn startar

disks-plan-move-system-grow = Flytta ”{ $name }” till de { $room } som är lediga framför den nästa gång datorn startar och utöka den sedan med de { $rest } som är lediga efter den

disks-plan-grow = Utöka ”{ $name }” med { $change }

disks-plan-shrink = Krymp ”{ $name }” med { $change }

disks-plan-move =
    { $direction ->
        [left]
            { $sizing ->
                [grow] Flytta ”{ $name }” { $distance } åt vänster och utöka den med { $change }
                [shrink] Flytta ”{ $name }” { $distance } åt vänster och krymp den med { $change }
               *[none] Flytta ”{ $name }” { $distance } åt vänster
            }
       *[right]
            { $sizing ->
                [grow] Flytta ”{ $name }” { $distance } åt höger och utöka den med { $change }
                [shrink] Flytta ”{ $name }” { $distance } åt höger och krymp den med { $change }
               *[none] Flytta ”{ $name }” { $distance } åt höger
            }
    }

disks-plan-create = Skapa en { $size } stor { $filesystem }-partition

disks-plan-create-named = Skapa en { $size } stor { $filesystem }-partition med namnet ”{ $name }”

disks-plan-create-empty = Skapa en partition på { $size } utan filsystem

disks-plan-create-empty-named = Skapa en partition på { $size } utan filsystem med namnet ”{ $name }”

disks-plan-delete = Ta bort ”{ $name }” ({ $size })

disks-plan-format = Formatera ”{ $name }” som { $filesystem }

disks-plan-format-named = Formatera ”{ $name }” som { $filesystem } med namnet ”{ $label }”

disks-plan-change = För ”{ $name }”, { $changes }

disks-plan-change-label = byt namn till ”{ $label }”

disks-plan-change-label-remove = ta bort dess namn

disks-plan-change-name = ange partitionsnamnet ”{ $name }”

disks-plan-change-name-clear = rensa dess partitionsnamn

disks-plan-change-type = ändra dess typ till { $type }

disks-plan-change-flags = ändra dess flaggor

disks-plan-loss-erased = Allt på ”{ $name }” ({ $size }) raderas.

disks-plan-loss-moving = När ”{ $name }” flyttas kopieras hela dess innehåll på { $size }. Låt datorn vara på och enheten vara ansluten tills det är klart, annars kan innehållet gå förlorat.

disks-editor-outcome =
    { $state ->
        [running] Verkställer ändringar
        [failed] Vissa ändringar kunde inte genomföras
       *[done] Alla ändringar har genomförts
    }

disks-apply-title =
    { $count ->
        [one] Verkställa den här ändringen på { $name }?
       *[other] Verkställa { $count } ändringar på { $name }?
    }

disks-apply-final = Detta kan inte ångras när det väl har påbörjats.

disks-apply-final-unmounts = Partitionerna som används avmonteras först. Detta kan inte ångras när det väl har påbörjats.
