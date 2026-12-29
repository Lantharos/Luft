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
