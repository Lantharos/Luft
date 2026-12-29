

rover-closing-title = Rover arbetar fortfarande

rover-closing-description = Filer kopieras, flyttas eller raderas fortfarande. Om du stänger nu avbryts arbetet mitt i.

rover-closing-close = Stäng ändå

rover-closing-keep = Håll öppet

rover-compress-title-one = Komprimera ”{ $name }”

rover-compress-title =
    { $count ->
        [one] Komprimera { $count } objekt
       *[other] Komprimera { $count } objekt
    }

rover-compress-name = Arkivnamn

rover-compress-format = Format

rover-compress-zip-hint = Öppnas på alla datorer.

rover-compress-tar-hint = Mindre och snabbare, för Linux och andra Unix-system.

rover-compress-confirm = Komprimera

rover-conflict-title =
    { $kind ->
        [folder] En mapp med namnet ”{ $name }” finns redan här
       *[other] Ett objekt med namnet ”{ $name }” finns redan här
    }

rover-conflict-merge-description = Om du slår ihop behålls båda och du får en ny fråga om filer med samma namn.

rover-conflict-replace-description = Om du ersätter flyttas det befintliga objektet till papperskorgen.

rover-conflict-existing = Finns redan här

rover-conflict-moving = Flyttas

rover-conflict-copying = Kopieras

rover-conflict-in = I { $folder }

rover-conflict-size = Storlek

rover-conflict-modified = Ändrad

rover-conflict-modified-unknown = Okänt

rover-conflict-apply-to-all = Gör så vid alla konflikter

rover-conflict-stop = Stoppa

rover-conflict-skip = Hoppa över

rover-conflict-keep-both = Behåll båda

rover-conflict-merge = Slå ihop

rover-conflict-replace = Ersätt

rover-look-title-one = Ikon för ”{ $name }”

rover-look-title =
    { $count ->
        [one] Ikon för { $count } mapp
       *[other] Ikon för { $count } mappar
    }

rover-look-color = Färg

rover-look-color-default = Standard

rover-look-icon = Ikon

rover-look-reset = Återställ

rover-look-save = Spara

rover-ask-title = Logga in

rover-ask-as = Logga in som

rover-ask-as-user = Registrerad användare

rover-ask-as-guest = Gäst

rover-ask-username = Användarnamn

rover-ask-domain = Domän

rover-ask-password = Lösenord

rover-ask-remember = Kom ihåg lösenordet

rover-connect-title = Anslut till server

rover-connect-address = Serveradress

rover-connect-address-example = sftp://example.com eller smb://server/share

rover-connect-protocol = Ansluter med { $protocol }

rover-connect-protocols = SFTP, Windows-delningar (SMB), FTP, WebDAV eller NFS

rover-connect-keep = Behåll i sidofältet

rover-connect-recent = Senaste

rover-connect-nearby = På det här nätverket

rover-connect-looking = Söker efter servrar

rover-connect-forget = Glöm { $address }

rover-connect = Anslut

rover-delete-forever-title =
    { $count ->
        [1] Vill du radera objektet permanent?
       *[other] Vill du radera { $count } objekt permanent?
    }

rover-delete-forever-description = Det går inte att ångra.

rover-delete-forever-confirm = Radera

rover-empty-trash-title = Vill du tömma papperskorgen?

rover-empty-trash-description = Allt i den raderas permanent.

rover-properties-items =
    { $count ->
        [one] { $count } objekt
       *[other] { $count } objekt
    }

rover-properties-kind = Typ

rover-properties-kind-drive = Disk

rover-properties-kind-folders =
    { $folders ->
        [one] { $folders } mapp
       *[other] { $folders } mappar
    }

rover-properties-kind-files =
    { $files ->
        [one] { $files } fil
       *[other] { $files } filer
    }

rover-properties-kind-mixed =
    { $folders ->
        [one] { $folders } mapp
       *[other] { $folders } mappar
    } och { $files ->
        [one] { $files } fil
       *[other] { $files } filer
    }

rover-properties-size = Storlek

rover-properties-drive-size = { $used } av { $total } används

rover-properties-file-size =
    { $size } ({ $bytes ->
        [one] { $bytes } byte
       *[other] { $bytes } byte
    })

rover-properties-measuring = Mäter

rover-properties-contents =
    { $size } · { $files ->
        [one] { $files } fil
       *[other] { $files } filer
    }

rover-properties-contents-folders =
    { $size } · { $files ->
        [one] { $files } fil
       *[other] { $files } filer
    }, { $folders ->
        [one] { $folders } mapp
       *[other] { $folders } mappar
    }

rover-properties-free = Ledigt

rover-properties-location = Plats

rover-properties-several-folders = Flera mappar

rover-properties-points-to = Pekar på

rover-properties-dimensions = Mått

rover-properties-pixels = { $width } × { $height } pixlar

rover-properties-created = Skapad

rover-properties-modified = Ändrad

rover-properties-opened = Öppnad

rover-properties-owner = Ägare

rover-properties-owner-value = { $owner } · grupp { $group }

rover-properties-permissions = Behörigheter

rover-properties-owner-only = Bara { $owner } kan ändra dem.

rover-properties-opens-with = Öppnas med

rover-properties-allow-running = Tillåt körning

rover-properties-choose-app = Välj en app

rover-properties-no-app = Ingen installerad app öppnar den här filtypen

rover-properties-done = Klar

rover-permissions-owner = Ägare

rover-permissions-group = Grupp

rover-permissions-everyone = Alla

rover-permissions-read = Läsa

rover-permissions-write = Skriva

rover-permissions-open = Öppna

rover-permissions-run = Köra

rover-permissions-can =
    { $who ->
        [owner]
            { $right ->
                [read] Ägaren kan läsa
                [write] Ägaren kan skriva
                [open] Ägaren kan öppna
               *[run] Ägaren kan köra
            }
        [group]
            { $right ->
                [read] Gruppen kan läsa
                [write] Gruppen kan skriva
                [open] Gruppen kan öppna
               *[run] Gruppen kan köra
            }
       *[everyone]
            { $right ->
                [read] Alla kan läsa
                [write] Alla kan skriva
                [open] Alla kan öppna
               *[run] Alla kan köra
            }
    }

rover-rename-title =
    { $count ->
        [one] Byt namn på { $count } objekt
       *[other] Byt namn på { $count } objekt
    }

rover-rename-how = Hur namn ska ändras

rover-rename-mode-replace = Ersätt text

rover-rename-mode-number = Numrera

rover-rename-mode-case = Ändra skiftläge

rover-rename-find = Sök

rover-rename-replacement = Ersätt med

rover-rename-match-case = Matcha skiftläge

rover-rename-base = Namn

rover-rename-base-placeholder = Namn före numret

rover-rename-start = Börja på

rover-rename-digits = Siffror

rover-rename-case = Skiftläge

rover-rename-case-lower = gemener

rover-rename-case-upper = VERSALER

rover-rename-case-title = Stor Bokstav För Varje Ord

rover-rename-case-sentence = Stor bokstav först

rover-rename-confirm = Byt namn

rover-rename-confirm-count =
    { $count ->
        [one] Byt namn på { $count } objekt
       *[other] Byt namn på { $count } objekt
    }

rover-search-title = Sök i { $folder }

rover-search-field = Namn eller text

rover-search-start = Skriv för att söka i mappen och allt som finns i den

rover-search-searching = Söker

rover-search-so-far =
    { $count ->
        [one] { $count } träff hittills
       *[other] { $count } träffar hittills
    }

rover-search-nothing = Inga träffar

rover-search-results =
    { $count ->
        [one] { $count } träff
       *[other] { $count } träffar
    }

rover-search-truncated =
    { $count ->
        [one] Visar de första { $shown } av { $count } träffar. Begränsa sökningen för att se färre.
       *[other] Visar de första { $shown } av { $count } träffar. Begränsa sökningen för att se färre.
    }

rover-search-results-label = Resultat

rover-search-kind = Typ

rover-search-kind-any = Alla typer

rover-search-kind-folder = Mappar

rover-search-kind-document = Dokument

rover-search-kind-image = Bilder

rover-search-kind-video = Videor

rover-search-kind-audio = Ljud

rover-search-kind-archive = Arkiv

rover-search-kind-code = Kod

rover-search-modified = Ändrad

rover-search-modified-any = När som helst

rover-search-modified-day = Senaste dygnet

rover-search-modified-week = Senaste veckan

rover-search-modified-month = Senaste månaden

rover-search-modified-year = Senaste året

rover-search-size = Storlek

rover-search-size-any = Alla storlekar

rover-search-size-small = Under 1 MB

rover-search-size-medium = 1 till 100 MB

rover-search-size-large = Över 100 MB

rover-search-contents = Sök inuti filer

rover-rename-problem-empty = Tomt namn

rover-rename-problem-slash = Namn får inte innehålla /

rover-rename-problem-repeated = Används mer än en gång

rover-rename-problem-taken = Finns redan i mappen

rover-compress-default-name = Arkiv

rover-look-icon-folder = Mapp

rover-look-icon-star = Stjärna

rover-look-icon-heart = Hjärta

rover-look-icon-bookmark = Bokmärke

rover-look-icon-file-text = Dokument

rover-look-icon-download = Hämtade filer

rover-look-icon-image = Bilder

rover-look-icon-video = Videor

rover-look-icon-music = Musik

rover-look-icon-monitor = Skrivbord

rover-look-icon-briefcase = Arbete

rover-look-icon-graduation-cap = Skola

rover-look-icon-book-open = Läsning

rover-look-icon-code = Kod

rover-look-icon-terminal = Terminal

rover-look-icon-flask-conical = Vetenskap

rover-look-icon-lightbulb = Idéer

rover-look-icon-palette = Konst

rover-look-icon-pen-tool = Design

rover-look-icon-camera = Foton

rover-look-icon-film = Filmer

rover-look-icon-headphones = Poddar

rover-look-icon-gamepad-2 = Spel

rover-look-icon-trophy = Pokal

rover-look-icon-dumbbell = Träning

rover-look-icon-plane = Resor

rover-look-icon-map = Kartor

rover-look-icon-mountain = Friluftsliv

rover-look-icon-car = Bil

rover-look-icon-house = Hem

rover-look-icon-building-2 = Kontor

rover-look-icon-wallet = Pengar

rover-look-icon-receipt = Kvitton

rover-look-icon-shopping-bag = Shopping

rover-look-icon-gift = Presenter

rover-look-icon-calendar = Planer

rover-look-icon-users = Familj

rover-look-icon-baby = Barn

rover-look-icon-dog = Hund

rover-look-icon-cat = Katt

rover-look-icon-leaf = Trädgård

rover-look-icon-sun = Sommar

rover-look-icon-coffee = Kaffe

rover-look-icon-utensils = Recept

rover-look-icon-rocket = Projekt

rover-look-icon-cloud = Moln

rover-look-icon-archive = Arkiv

rover-look-icon-lock = Privat

rover-look-color-red = Röd

rover-look-color-orange = Orange

rover-look-color-yellow = Gul

rover-look-color-green = Grön

rover-look-color-teal = Blågrön

rover-look-color-blue = Blå

rover-look-color-purple = Lila

rover-look-color-pink = Rosa

rover-encrypt-title-one = Kryptera { $name }

rover-encrypt-title = Kryptera { $count } objekt

rover-encrypt-password = Lösenord

rover-encrypt-confirm = Bekräfta lösenord

rover-encrypt-mismatch = Lösenorden stämmer inte överens

rover-encrypt-add-key = Lägg till säkerhetsnyckel

rover-encrypt = Kryptera

rover-recovery-title = Din återställningsnyckel

rover-recovery-description = Om alla lösenord och nycklar går förlorade kan den här nyckeln fortfarande låsa upp det.

rover-recovery-beside = Förvara inte nyckeln bredvid det den låser upp. Då kan den inte skydda innehållet.

rover-key-add-title = Lägg till en säkerhetsnyckel

rover-key-add = Lägg till

rover-key-plug-in = Anslut säkerhetsnyckeln

rover-key-pin = PIN-kod

rover-key-choose-pin = Välj en PIN-kod för nyckeln

rover-key-confirm-pin = Bekräfta PIN-kod

rover-key-pin-mismatch = PIN-koderna stämmer inte överens

rover-key-touch = Rör vid säkerhetsnyckeln

rover-key-touch-again = Rör vid den igen

rover-key-unnamed = Säkerhetsnyckel

rover-key-remove = Ta bort { $name }

rover-unlock-title = Öppna { $name }

rover-unlock-vault-title = Lås upp { $name }

rover-unlock = Lås upp

rover-unlock-with = Lås upp med

rover-unlock-password = Lösenord

rover-unlock-key = Säkerhetsnyckel

rover-unlock-recovery = Återställningsnyckel

rover-encrypted-not-yours = Det här krypterades inte för dig

rover-vault-idle = Lås vid inaktivitet

rover-vault-idle-never = Aldrig

rover-vault-idle-after =
    { $minutes ->
        [60] Efter en timme
        [one] Efter { $minutes } minut
       *[other] Efter { $minutes } minuter
    }

rover-continue = Fortsätt

rover-decrypt = Dekryptera

rover-decrypt-title =
    { $count ->
        [one] Dekryptera { $name }
       *[other] Dekryptera { $count } objekt
    }

rover-change-lock-title = Lösenord och nycklar för { $name }

rover-change-password-set = Lösenord

rover-change-password-none = Inget lösenord

rover-change-password = Ändra lösenord

rover-change-password-add = Lägg till lösenord

rover-change-password-remove = Ta bort

rover-change-save = Spara

rover-share-title = Dela en krypterad kopia av { $name }

rover-share-with = Lås med

rover-share-password = Ett lösenord

rover-share-person = Deras nyckel

rover-share-person-field = Deras age-nyckel

rover-share-my-key = Din nyckel

rover-share-save = Spara kopia

rover-share-saved = Krypterad kopia sparad

rover-my-key-title = Din krypteringsnyckel

rover-my-key-description = Andra krypterar filer med den här nyckeln för att dela dem med dig.

rover-my-key-copy = Kopiera

rover-my-key-copied = Kopierad
