disks-cancel = Avbryt
disks-done = Klar
disks-back = Tillbaka
disks-continue = Fortsätt
disks-save = Spara
disks-drives = Diskar
disks-no-drives = Inga diskar hittades.
disks-more = Fler alternativ för { $name }
disks-segment = { $name }, { $size }
    .tooltip = { $name } · { $size }
disks-used = { $size } används
disks-free = { $size } ledigt
disks-untitled = Namnlös
disks-name = Namn
disks-name-limit = { $limit ->
    [one] Högst { $limit } tecken för det här formatet
   *[other] Högst { $limit } tecken för det här formatet
}
disks-explore = Visa vad som använder utrymmet
disks-editor-title = Partitioner på { $drive }
disks-drive-system = Kör det här systemet
disks-drive-remove = Ta bort säkert
disks-drive-eject = Mata ut
disks-partitions = Partitioner
disks-no-partitions = Inga partitioner
disks-free-luft-waiting = { $size }, Luft tar utrymmet vid nästa start
disks-free-keep = Behåll ledigt
disks-free-give-luft = Ge till Luft…
disks-new = Ny…
disks-new-partition = Ny partition
disks-systems = Andra system
disks-systems-remove = Ta bort…
disks-drive-kind = { $kind ->
    [nvme] NVMe-disk
    [ssd] SSD
    [hdd] Hårddisk
    [usb] USB-disk
    [card] Minneskort
    [optical] Optisk enhet
   *[image] Diskavbildning
}
disks-drive-summary = { $kind ->
    [nvme] NVMe-disk på { $size }
    [ssd] SSD på { $size }
    [hdd] Hårddisk på { $size }
    [usb] USB-disk på { $size }
    [card] Minneskort på { $size }
    [optical] Optisk enhet på { $size }
   *[image] Diskavbildning på { $size }
}
disks-free-space = Ledigt utrymme
disks-partition-numbered = Partition { $number }
disks-filesystem-unknown = Okänt
disks-filesystem-none = Inget filsystem
disks-filesystem-swap = Växlingsutrymme
disks-filesystem-encrypted = Krypterat
disks-job = { $operation ->
    [formatting] Formaterar
    [erasing] Raderar
    [creating] Skapar
    [deleting] Tar bort
    [changing] Ändrar
    [resizing] Ändrar storlek
    [mounting] Monterar
    [unmounting] Avmonterar
    [unlocking] Låser upp
    [locking] Låser
    [checking] Kontrollerar
    [repairing] Reparerar
    [testing] Testar
    [ejecting] Matar ut
    [powering-off] Stänger av
   *[other] Arbetar
}
disks-job-progress = { $operation ->
    [formatting] Formaterar { $progress }
    [erasing] Raderar { $progress }
    [creating] Skapar { $progress }
    [deleting] Tar bort { $progress }
    [changing] Ändrar { $progress }
    [resizing] Ändrar storlek { $progress }
    [mounting] Monterar { $progress }
    [unmounting] Avmonterar { $progress }
    [unlocking] Låser upp { $progress }
    [locking] Låser { $progress }
    [checking] Kontrollerar { $progress }
    [repairing] Reparerar { $progress }
    [testing] Testar { $progress }
    [ejecting] Matar ut { $progress }
    [powering-off] Stänger av { $progress }
   *[other] Arbetar { $progress }
}
disks-partition-type-linux-data = Linux-data
disks-partition-type-linux-root = Linux-rot
disks-partition-type-linux-home = Linux-hemkatalog
disks-partition-type-linux-encrypted = Krypterad Linux-partition
disks-partition-type-luft-state = Krypterad lagring för Luft
disks-partition-type-linux-lvm = Linux LVM
disks-partition-type-linux-swap = Linux-växlingsutrymme
disks-partition-type-linux-boot = Linux-start
disks-partition-type-efi = EFI-system
disks-partition-type-bios-boot = BIOS-start
disks-partition-type-microsoft-data = Grundläggande Microsoft-datapartition
disks-partition-type-microsoft-reserved = Reserverad för Microsoft
disks-partition-type-windows-recovery = Windows-återställning
disks-partition-type-apple-hfs = Apple HFS+
disks-partition-type-apple-apfs = Apple APFS
disks-partition-type-linux = Linux
disks-partition-type-ntfs-exfat = NTFS eller exFAT
disks-partition-type-extended = Utökad
disks-flag-firmware = Behövs av den fasta programvaran
    .description = Verktyg lämnar den orörd även om den ser oanvänd ut
disks-flag-legacy-boot = Startbar på äldre datorer
    .description = Markerar den för datorer som startar utan UEFI
disks-flag-hidden = Dold
    .description = Filhanterare visar den inte
disks-flag-no-automount = Montera inte automatiskt
    .description = Den förblir avmonterad tills någon monterar den
disks-flag-bootable = Startbar
    .description = Markerar den som partitionen datorn startar från
disks-health-title = { $state ->
    [failing] Håller på att gå sönder
    [warning] Slits ut
   *[good] Frisk
}
disks-health-summary = { $state ->
    [failing] Säkerhetskopiera dina filer nu
   *[warning] Säkerhetskopiera allt viktigt
}
disks-health-use = { $duration } i drift
disks-health-advice-failing = Säkerhetskopiera dina filer nu och byt ut disken snart.
disks-health-advice-warning = Säkerhetskopiera allt viktigt och håll ett öga på disken.
disks-health-advice-sectors = { $count ->
    [one] { $count } sektor kan inte längre läsas tillförlitligt. Säkerhetskopiera allt viktigt.
   *[other] { $count } sektorer kan inte längre läsas tillförlitligt. Säkerhetskopiera allt viktigt.
}
disks-selftest-passed = Godkänt förra gången
disks-selftest-stopped = Stoppat förra gången
disks-selftest-problems = Problem hittades förra gången
disks-action-open = Öppna
disks-action-mount = Montera
disks-action-unmount = Avmontera
disks-action-unlock = Lås upp
disks-action-lock = Lås
disks-action-pause = Pausa
disks-action-resume = Återuppta
disks-action-details = Detaljer
disks-action-rename = Byt namn…
disks-action-startup = Montera vid start…
disks-action-resize = Ändra storlek eller flytta…
disks-action-encryption = Kryptering
disks-action-encrypt = Aktivera kryptering…
disks-action-passphrase = Ändra lösenfras…
disks-action-forget = Glöm sparad lösenfras
disks-action-save-image = Spara som diskavbildning…
disks-action-restore-image = Återställ diskavbildning…
disks-action-format = Formatera…
disks-action-delete = Radera partition
disks-action-drive-details = Diskdetaljer
disks-action-edit = Redigera partitioner…
disks-action-format-drive = Formatera disk…
disks-action-move-luft = Flytta Luft till en annan disk…
disks-details-kind = Typ
disks-details-size = Storlek
disks-details-size-bytes = { $count ->
    [one] { $size } ({ $count } byte)
   *[other] { $size } ({ $count } byte)
}
disks-details-model = Modell
disks-details-serial = Serienummer
disks-details-device = Enhet
disks-details-table = Partitionstabell
disks-details-table-kind = { $table ->
    [gpt] GUID (GPT)
    [dos] Master Boot Record
   *[none] Ingen
}
disks-details-access = Åtkomst
disks-details-read-only = Skrivskyddad
disks-details-format = Format
disks-details-encrypted = { $filesystem }, krypterat
disks-details-locked = Krypterat, låst
disks-details-holds = Innehåller
disks-details-holds-luft = Luft, dina filer och dina appar
disks-details-holds-system = Luft och dina appar
disks-details-holds-files = Allas filer och inställningar
disks-details-mounted-at = Monterad på
disks-details-startup = Vid start
disks-details-startup-mounts = Monteras på { $folder }
disks-details-technical = Tekniska detaljer
disks-details-technical-title = Tekniska detaljer för { $name }
disks-details-uuid = UUID
disks-details-contents-uuid = Innehållets UUID
disks-details-partition-type = Partitionstyp
disks-details-partition-name = Partitionsnamn
disks-details-partition = Partition
disks-details-partition-number = { $number } på { $device }
disks-health-dialog-title = { $state ->
    [good] Disken är i gott skick
   *[other] Disken behöver ses över
}
disks-health-temperature = Temperatur
disks-health-powered-on = Påslagen i
disks-health-bad-sectors = Oläsbara sektorer
disks-health-selftest = Självtest
disks-health-selftest-running = Körs
disks-health-selftest-running-progress = Körs, { $progress } klart
disks-health-selftest-never = Aldrig kört
disks-health-stop-test = Stoppa testet
disks-health-quick-test = Snabbtest
    .tooltip = Tar ett par minuter medan du fortsätter använda disken
disks-health-full-test = Fullständigt test
    .tooltip = Kan ta timmar medan du fortsätter använda disken
disks-rename-title = Byt namn på ”{ $name }”
disks-rename-action = Byt namn
disks-startup-title = Montera ”{ $name }” vid start
disks-startup-enabled = Montera för alla när datorn startar
disks-startup-folder = Mapp
disks-startup-folder-invalid = Ange en fullständig sökväg till en mapp, till exempel /mnt/data
disks-startup-read-only = Skrivskyddad
disks-create-title = Ny partition
disks-create-size = Storlek
disks-create-action = Skapa
disks-create-working = Skapar
disks-format-partition-title = Formatera partition
disks-format-drive-title = Formatera disk
disks-format-partition-loss = Allt på ”{ $name }” på { $drive } raderas.
disks-format-drive-loss = Alla partitioner och allt på { $drive } ({ $size }) raderas.
disks-format-action = Radera och formatera
disks-format-working = Formaterar

disks-format-purpose = Använd med

disks-format-purpose-everywhere = Alla datorer

disks-format-purpose-linux = Bara Linux

disks-format-purpose-other = Annat

disks-format-hint-everywhere = exFAT · Windows, Mac, Linux, kameror och tv-apparater

disks-format-hint-linux = ext4 · Snabbast på Linux, kan krypteras

disks-format-filesystem = Format

disks-format-needs = { $filesystem } (kräver { $missing })

disks-format-needs-software = { $filesystem } (kräver extra programvara)

disks-format-encrypt = Kryptera med en lösenfras
    .tooltip = Ingen kan läsa innehållet utan lösenfrasen

disks-format-overwrite = Skriv över gamla data
    .tooltip = Då kan de inte återställas. Det tar mycket längre tid.

disks-passphrase = Lösenfras

disks-passphrase-confirm = Bekräfta lösenfrasen

disks-passphrase-mismatch = Lösenfraserna stämmer inte överens

disks-remember = Spara i min nyckelring

disks-size-gigabytes = { $label } i gigabyte

disks-size-gigabytes-unit = GB

disks-typed-name = Disken är inbyggd i datorn. Skriv dess namn för att radera den: { $name }

disks-typed-name-label = Diskens namn

disks-delete-title = Radera ”{ $name }”?

disks-delete-description = Partitionen och allt innehåll på den ({ $size }) tas bort från { $drive }. Detta kan inte ångras.

disks-delete-action = Radera partition

disks-discard-title = Förkasta de planerade ändringarna?

disks-discard-description = Ingenting på disken har ändrats ännu.

disks-discard-action = Förkasta

disks-still-working = Diskar arbetar fortfarande

disks-still-working-description =
    { $work ->
        [writing] En diskavbildning håller fortfarande på att skrivas. Om du stoppar nu blir disken bara delvis skriven och avbildningen måste skrivas om.
        [saving] En diskavbildning håller fortfarande på att sparas. Om du stoppar nu blir den ofullständig.
       *[other] Programmet kan stängas när detta är klart. Om du stoppar mitt i arbetet kan disken bli oläsbar.
    }

disks-still-working-stop = Stoppa

disks-still-working-keep = Fortsätt

disks-trash-title = Flytta ”{ $name }” till papperskorgen?

disks-trash-description =
    { $kind ->
        [folder] Mappen och allt i den tar upp { $size }, som frigörs när papperskorgen töms.
       *[file] Filen tar upp { $size }, som frigörs när papperskorgen töms.
    }

disks-trash-action = Flytta till papperskorgen

disks-clean-trash = Tömma papperskorgen?

disks-clean-trash-description = Allt i den, { $size }, raderas permanent.

disks-clean-trash-action = Töm papperskorgen

disks-clean-downloads = Flytta gamla objekt i Hämtade filer till papperskorgen?

disks-clean-downloads-description =
    { $count ->
        [one] { $count } objekt i Hämtade filer har inte ändrats på över 30 dagar. Det tar upp { $size }, som frigörs när papperskorgen töms.
       *[other] { $count } objekt i Hämtade filer har inte ändrats på över 30 dagar. De tar upp { $size }, som frigörs när papperskorgen töms.
    }

disks-clean-downloads-action = Flytta till papperskorgen

disks-clean-caches = Rensa apparnas cacheminnen?

disks-clean-caches-description = Detta frigör upp till { $size }. Vissa appar kan öppnas långsammare nästa gång.

disks-clean-caches-action = Rensa cacheminnen

disks-image-progress =
    { $direction ->
        [writing]
            { $finished ->
                [yes] Diskavbildningen har skrivits
               *[no] Skriver diskavbildning
            }
       *[saving]
            { $finished ->
                [yes] Diskavbildningen har sparats
               *[no] Sparar diskavbildning
            }
    }

disks-image-copied = { $size } kopierat

disks-image-progress-total = { $copied } av { $total }

disks-image-progress-rate = { $copied } av { $total } · { $rate }/s

disks-image-save-title = Spara som diskavbildning

disks-image-file = Filnamn

disks-image-folder = Mapp

disks-image-change-folder = Ändra…

disks-image-write-title = Skriv ”{ $name }” till en disk

disks-image-write-none = Anslut en disk på minst { $size }.

disks-image-write-confirm = Skriva ”{ $name }” till { $drive }?

disks-image-write-loss = Allt på { $drive } ({ $size }) raderas och ersätts av avbildningen { $image }. Detta kan inte ångras.

disks-restore-title = Skriva ”{ $name }”?

disks-restore-drive = Allt på { $drive } ({ $size }) ersätts av avbildningen { $image }. Detta kan inte ångras.

disks-restore-partition = Allt på ”{ $name }” på { $drive } ersätts av avbildningen { $image }. Detta kan inte ångras.

disks-restore-action = Radera och skriv

disks-encryption-title = ”{ $name }” är krypterad

disks-encryption-title-encrypting = Krypterar ”{ $name }”

disks-encryption-title-decrypting = Dekrypterar ”{ $name }”

disks-encryption-unavailable = Kryptering av diskar är inte tillgänglig på den här datorn.

disks-encryption-auto-unlock = Lås upp automatiskt
    .hint =
        { $drive ->
            [removable] Låses upp utan att fråga när du ansluter den
           *[built-in] Låses upp utan att fråga när datorn startar
        }

disks-encryption-recovery-key = Återställningsnyckel
    .hint = Låser upp den när inget annat fungerar

disks-encryption-recovery-key-show = Visa

disks-encryption-recovery-key-new = Ny nyckel…

disks-encryption-passphrase = Lösenfras
    .hint = Låser upp den på den här datorn och på andra datorer

disks-encryption-passphrase-change = Ändra…

disks-encryption-saved = Sparad i din nyckelring
    .hint = Du behöver inte skriva något för att låsa upp den på den här datorn

disks-encryption-forget = Glöm

disks-encryption-turn-off-more = Stäng av kryptering…

disks-encryption-turn-off-title = Stänga av krypteringen för ”{ $name }”?

disks-encryption-turn-off-description = Därefter kan alla som har disken läsa innehållet.

disks-encryption-turn-off = Stäng av kryptering

disks-encryption-key-prompt = Lösenfras eller återställningsnyckel

disks-encryption-own-key-prompt = Lösenord eller återställningsnyckel

disks-encryption-wrong-key = Lösenfrasen eller återställningsnyckeln låser inte upp den

disks-encryption-wrong-own-key = Lösenordet eller återställningsnyckeln är fel

disks-encryption-row-running =
    { $change ->
        [decrypt] Dekrypterar… { $progress }
       *[encrypt] Krypterar… { $progress }
    }

disks-encryption-row-paused =
    { $change ->
        [decrypt] Dekryptering pausad
       *[encrypt] Kryptering pausad
    }

disks-encryption-row-waiting =
    { $change ->
        [decrypt] Väntar på dekryptering
       *[encrypt] Väntar på kryptering
    }

disks-encryption-paused = Pausad vid { $progress }. Arbetet fortsätter när du återupptar det.

disks-encryption-waiting = { $progress } klart. Arbetet fortsätter när disken är ansluten och upplåst.

disks-encryption-progress = { $progress } klart

disks-encryption-progress-seconds = { $progress } klart, mindre än en minut kvar

disks-encryption-progress-minutes =
    { $count ->
        [one] { $progress } klart, ungefär { $count } minut kvar
       *[other] { $progress } klart, ungefär { $count } minuter kvar
    }

disks-encryption-progress-hours =
    { $count ->
        [one] { $progress } klart, ungefär { $count } timme kvar
       *[other] { $progress } klart, ungefär { $count } timmar kvar
    }

disks-recovery-key-title = Återställningsnyckel för ”{ $name }”

disks-recovery-key-description = Förvara en kopia någon annanstans än på den här disken och datorn.

disks-encrypt-title = Kryptera ”{ $name }”

disks-encrypt-blocked = ”{ $name }” kan inte krypteras

disks-encrypt-reformat = ”{ $name }” kan bara krypteras genom formatering

disks-encrypt-description = Dina filer finns kvar där de är.

disks-encrypt-reformat-description = Detta raderar allt på den. Kopiera först det du vill behålla.

disks-encrypt-key = Spara återställningsnyckeln

disks-encrypt-key-description = Förvara den någon annanstans än på den här disken och datorn.

disks-encrypt-unlock = Hur den låses upp

disks-encrypt-use-passphrase = Använd en lösenfras
    .hint =
        { $drive ->
            [removable] För att öppna den på andra datorer
           *[built-in] Begärs när den inte låses upp automatiskt
        }

disks-encrypt-choose = Välj minst ett alternativ.

disks-encrypt-ready = Redo att kryptera

disks-encrypt-ready-reformat = Redo att radera och kryptera

disks-encrypt-summary-erased = Allt på ”{ $name }” raderas.

disks-encrypt-summary-formatted = Den formateras som ext4 och krypteras.

disks-encrypt-summary-auto =
    { $drive ->
        [removable] Den låses upp automatiskt när du ansluter den till den här datorn.
       *[built-in] Den låses upp automatiskt när datorn startar.
    }

disks-encrypt-summary-background = Den är otillgänglig i några sekunder och krypteras sedan i bakgrunden medan du använder den.

disks-encrypt-summary-until-done = Tills det är klart öppnas den med återställningsnyckeln i stället för lösenfrasen.

disks-encrypt-summary-keep-on =
    { $drive ->
        [removable] Anslut datorn till strömmen och låt disken vara ansluten. Ett avbrott pausar bara arbetet.
       *[built-in] Anslut datorn till strömmen. Ett avbrott pausar bara arbetet.
    }

disks-encrypt-finish = Kryptera

disks-encrypt-finish-reformat = Radera och kryptera

disks-encrypt-starting = Startar

disks-unlock-title = Lås upp ”{ $name }”

disks-unlock-wrong = Lösenfrasen är fel

disks-unlock-working = Låser upp

disks-passphrase-change-title = Ändra lösenfras för ”{ $name }”

disks-passphrase-current = Nuvarande lösenfras

disks-passphrase-current-wrong = Den nuvarande lösenfrasen är fel

disks-passphrase-new = Ny lösenfras

disks-passphrase-new-confirm = Bekräfta ny lösenfras

disks-passphrase-change-action = Ändra

disks-luft-move =
    { $stage ->
        [paused] Luft slutför flytten vid nästa start
        [finishing] Luft har nästan flyttat klart
       *[moving] Luft flyttas
    }

disks-luft-move-meanwhile = Du kan fortsätta använda datorn under tiden.

disks-image-choose-folder = Välj en mapp
