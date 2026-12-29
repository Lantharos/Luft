rover-files-not-folder = Sökvägen är inte en katalog: { $path }
rover-files-missing = Sökvägen finns inte: { $path }
rover-files-file-exists = Filen finns redan: { $path }
rover-files-folder-exists = Mappen finns redan: { $path }
rover-files-rename-root = Det går inte att byta namn på rotmappen
rover-files-name-taken = Ett objekt med det namnet finns redan
rover-files-invalid-name = ”{ $name }” är inget giltigt namn
rover-files-already-exists = { $name } finns redan
rover-files-renaming-root = Det går inte att byta namn på rotmappen
rover-files-same-name = Flera objekt skulle få namnet { $name }
rover-files-invalid-file-name = Ogiltigt filnamn
rover-files-invalid-source = Ogiltig källsökväg
rover-operations-cancelled = Åtgärden avbröts
rover-operations-answered = Frågan har redan besvarats
rover-operations-finished = Åtgärden är redan klar
rover-operations-already-here = Objekten finns redan i den här mappen
rover-operations-not-folder = Målet måste vara en mapp
rover-operations-inside-itself = En mapp kan inte placeras inuti sig själv
rover-operations-original-kept = ”{ $name }” ändrades under flytten, så originalet behålls också
rover-operations-contains-it = { $path } kan inte ersätta en mapp som innehåller den
rover-operations-no-space = Otillräckligt utrymme på { $drive }: behöver { $needed }, har { $available }
rover-operations-no-space-here = Otillräckligt utrymme på målet: behöver { $needed }, har { $available }
rover-operations-invalid-destination = Målsökvägen innehåller en ogiltig byte
rover-operations-free-space-unknown = Det gick inte att läsa ledigt utrymme på målet
rover-operations-keep-awake = Filer kopieras, flyttas eller raderas fortfarande
rover-size-bytes = { $count ->
    [one] { $count } byte
   *[other] { $count } byte
}
rover-size-kilobytes = { $size } kB
rover-size-megabytes = { $size } MB
rover-size-gigabytes = { $size } GB
rover-size-terabytes = { $size } TB
rover-size-petabytes = { $size } PB
rover-history-created = Skapade ”{ $name }”
rover-history-trashed = { $count ->
    [1] Flyttade ”{ $name }” till papperskorgen
    [one] Flyttade ”{ $name }” till papperskorgen
   *[other] Flyttade { $count } objekt till papperskorgen
}
rover-history-put-back = { $count ->
    [1] Lade tillbaka ”{ $name }”
    [one] Lade tillbaka ”{ $name }”
   *[other] Lade tillbaka { $count } objekt
}
rover-history-restored = { $count ->
    [one] Återställde { $count } objekt
   *[other] Återställde { $count } objekt
}
rover-history-trashed-again = { $count ->
    [one] Flyttade { $count } objekt till papperskorgen igen
   *[other] Flyttade { $count } objekt till papperskorgen igen
}
rover-history-renamed = Bytte namn från ”{ $from }” till ”{ $to }”
rover-history-renamed-back = Bytte tillbaka namnet från ”{ $from }” till ”{ $to }”
rover-history-renamed-many = { $count ->
    [one] Bytte namn på { $count } objekt
   *[other] Bytte namn på { $count } objekt
}
rover-history-names-restored = { $count ->
    [one] Återställde namnet på { $count } objekt
   *[other] Återställde namnen på { $count } objekt
}
rover-history-copied = { $count ->
    [1] Kopierade ”{ $name }” till ”{ $folder }”
    [one] Kopierade ”{ $name }” till ”{ $folder }”
   *[other] Kopierade { $count } objekt till ”{ $folder }”
}
rover-history-copies-removed = { $count ->
    [1] Tog bort kopian av ”{ $name }”
    [one] Tog bort kopian av ”{ $name }”
   *[other] Tog bort { $count } kopior
}
rover-history-moved = { $count ->
    [1] Flyttade ”{ $name }” till ”{ $folder }”
    [one] Flyttade ”{ $name }” till ”{ $folder }”
   *[other] Flyttade { $count } objekt till ”{ $folder }”
}
rover-history-moved-back = { $count ->
    [1] Flyttade tillbaka ”{ $name }”
    [one] Flyttade tillbaka ”{ $name }”
   *[other] Flyttade tillbaka { $count } objekt
}
rover-history-duplicated = { $count ->
    [1] Duplicerade ”{ $name }”
    [one] Duplicerade ”{ $name }”
   *[other] Duplicerade { $count } objekt
}
rover-history-compressed = { $count ->
    [1] Komprimerade ”{ $name }” till ”{ $archive }”
    [one] Komprimerade ”{ $name }” till ”{ $archive }”
   *[other] Komprimerade { $count } objekt till ”{ $archive }”
}
rover-history-extracted = { $count ->
    [1] Extraherade ”{ $name }”
    [one] Extraherade ”{ $name }”
   *[other] Extraherade { $count } objekt
}
rover-history-extracted-trashed = Flyttade de extraherade filerna till papperskorgen
rover-trash-cloud = Molndiskar har ingen papperskorg
rover-trash-unknown-location = Okänd plats för papperskorgen: { $path }
rover-trash-invalid-item = Ogiltigt objekt i papperskorgen: { $item }
rover-trash-outside = Objektet ligger utanför kända papperskorgar: { $item }
rover-trash-origin-unknown = Det gick inte att hitta ursprungsplatsen för { $path }
rover-trash-home-missing = Det gick inte att hitta användarens papperskorg
rover-trash-failed = Det gick inte att flytta objektet till papperskorgen
rover-trash-impossible = Objektet kan inte flyttas till papperskorgen
rover-archives-name-needed = Välj ett namn på arkivet
rover-archives-unknown = ”{ $name }” är inget arkiv som Rover kan öppna
rover-look-unsupported = Den här disken kan inte lagra mappikoner
rover-look-not-owner = Bara mappens ägare kan ändra dess ikon
rover-look-read-only = Disken är skrivskyddad
rover-apps-missing = Appen är inte längre installerad
rover-apps-converter-missing = Convertible är inte längre installerad
rover-apps-no-default = Den här filtypen kan inte ha en standardapp
rover-vcs-no-git = Git-programmet hittades inte
rover-vcs-git-failed = Det gick inte att köra Git från { $folder }: { $error }
rover-vcs-conflicts = Lös konflikterna innan du synkroniserar
rover-vcs-uncommitted = Checka in eller förkasta ändringarna före synkronisering
rover-vcs-behind = Fjärrarkivet har ändringar. Hämta dem först från en terminal.
rover-vcs-no-project = Inget versionshanterat projekt hittades
rover-vcs-message-required = Ett meddelande krävs
rover-vcs-folder-gone = Projektmappen finns inte längre: { $folder }
rover-vcs-untrusted = { $folder } är inte en betrodd mapp
rover-drives-system = System
rover-drives-home = Hem
rover-drives-not-found = Disken hittades inte: { $folder }
rover-drives-cant-unmount = { $drive } kan inte avmonteras
rover-drives-eject-failed = Det gick inte att mata ut { $drive }: { $error }
rover-drives-tool-exited = { $program } avslutades med { $status }
rover-drives-no-disks = Appen Diskar är inte installerad
rover-drives-not-drive = Det är ingen disk
rover-network-untrusted = Lås upp din iPhone och tryck på Lita på
rover-network-not-folder = Platsen kan inte öppnas som en mapp
rover-network-stopped = Nätverksanslutningen avbröts
rover-search-unsearchable = Mappen går inte att söka i
rover-terminal-no-folder = Mappen kan inte öppnas i en terminal
rover-terminal-missing = Appen Terminal är inte installerad
rover-terminal-failed = Det gick inte att starta Terminal: { $error }
rover-chooser-starting = Rover startar fortfarande
rover-chooser-closed = Filväljaren har redan stängts
rover-encryption-needs-a-way = Välj ett lösenord eller lägg till en säkerhetsnyckel
rover-encryption-wrong-password = Lösenordet låser inte upp filen
rover-encryption-wrong-recovery-key = Återställningsnyckeln låser inte upp filen
rover-encryption-not-recovery-key = Det är ingen återställningsnyckel
rover-encryption-not-yours = Det här är inte krypterat för dig
rover-encryption-damaged = Filen är skadad eller har ändrats
rover-encryption-too-slow = Det krävs mer beräkningsarbete för att öppna filen än Rover tillåter
rover-encryption-check-failed = Den krypterade kopian klarade inte kontrollen, så inget ändrades
rover-encryption-not-luft = Ändringar i filen kan inte sparas krypterade
rover-encryption-not-a-key = Det är ingen offentlig age-nyckel
rover-encryption-share-title = Spara krypterad kopia
rover-encryption-share-nowhere = Kopian kan inte sparas där
rover-encryption-not-plain-file = Bara vanliga filer utan ytterligare hårda länkar kan krypteras. Länkar kan inte krypteras.
rover-encryption-identity-damaged = Din krypteringsnyckel i nyckelringen är skadad
rover-encryption-unsaved = Ändringarna i ”{ $name }” är inte sparade
rover-encryption-unsaved-open = { $reason }. Spara igen när problemet är löst.
rover-encryption-unsaved-closed = { $reason }. Rover behåller ändringarna tills du loggar ut och försöker igen när du öppnar en krypterad fil.
rover-encryption-beside = ”{ $name }” kunde inte ta emot ändringarna
rover-encryption-beside-where = Ändringarna finns i ”{ $copy }” bredvid originalfilen.
rover-recovery-title = Återställningsnyckel
rover-recovery-subject = För krypterade filer
rover-recovery-explanation = Nyckeln öppnar det du krypterat om alla lösenord och säkerhetsnycklar går förlorade.
rover-recovery-save = Spara återställningsnyckel
rover-recovery-not-saved = Det gick inte att spara återställningsnyckeln
rover-recovery-not-printed = Det gick inte att skriva ut återställningsnyckeln
rover-recovery-file-name = Återställningsnyckel för krypterade filer.txt
rover-key-none = Anslut en säkerhetsnyckel som kan låsa upp detta
rover-key-needs-pin = Ange säkerhetsnyckelns PIN-kod
rover-key-wrong-pin = PIN-koden är fel
rover-key-blocked = Säkerhetsnyckeln är låst efter för många felaktiga PIN-koder
rover-key-pin-too-simple = Välj en längre PIN-kod
rover-key-timed-out = Du rörde inte vid säkerhetsnyckeln i tid
rover-key-failed = Säkerhetsnyckeln svarade inte
rover-key-add-again = Lägg till säkerhetsnyckeln igen
rover-vault-missing-gocryptfs = Krypterade mappar kräver gocryptfs
rover-vault-damaged = Det här valvet är skadat
rover-vault-in-the-way = Ett annat objekt har redan samma namn som mappen
rover-vault-failed = Det gick inte att öppna eller låsa valvet
rover-vault-unusual-contents = Mappen innehåller en disk, en enhet eller ett rör som inte kan läggas i ett valv
rover-chooser-confined = Bara din dokumentmapp kan öppnas här.
rover-managed = Din organisation tillåter inte att det här kontot bläddrar bland filer.
