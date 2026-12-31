## Buttons used across steps

setup-continue = Nastavi
setup-back = Nazad
setup-cancel = Otkaži
setup-not-now = Ne sada
setup-try-again = Pokušaj ponovo
setup-restart = Ponovo pokreni
setup-restart-now = Ponovo pokreni sada
setup-restart-later = Ponovo pokreni kasnije
setup-saving = Čuvanje

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Instaliranje Lufta
setup-installing-progress = Instaliranje, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Pretraži
setup-picker-no-match = Nema rezultata

## Welcome step: language, keyboard and time zone

setup-region-title = Dobro došli u Luft
setup-region-language = Jezik
setup-region-keyboard = Tastatura
setup-region-time-zone = Vremenska zona
setup-region-intro-guessed-computer = Krenimo s postavljanjem. Ovo smo pretpostavili na osnovu vašeg računara, pa promijenite ono što ne odgovara.
setup-region-intro-guessed = Krenimo s postavljanjem. Pretpostavili smo { $guesses }, pa promijenite ono što ne odgovara.
setup-region-guess-from-computer = { $fields } na osnovu vašeg računara
setup-region-guess-from-network = { $fields } na osnovu vaše mreže
setup-region-field-language = jezik
setup-region-field-keyboard = tastaturu
setup-region-field-time-zone = vremensku zonu

## Where Luft goes

setup-destination-choose-title = Gdje instalirati Luft?
setup-destination-choose-description = Odaberite kako će Luft stati na ovaj računar. Ništa se ne mijenja dok ne potvrdite.
setup-destination-alongside-title = Napravite mjesta pored Windowsa
setup-destination-alongside-description = Windows se smanjuje da napravi prostor za Luft. Vaši fajlovi u Windowsu ostaju kakvi jesu.
setup-destination-whole-title = Odaberite disk
setup-destination-whole-description = Luft zauzima cijeli disk. Sve na njemu se briše.
setup-destination-custom-title = Odaberite prostor za Luft
setup-destination-custom-description = Uredite diskove po svom u aplikaciji Diskovi.
setup-destination-meet-title = Pored Windowsa
setup-destination-meet-description = Meet Luft je već napravio ovaj prostor, pa Windows ostaje tačno onakav kakav jeste.
setup-destination-meet-drive-title = Na disku { $drive }
setup-destination-meet-drive-description = Meet Luft je već napravio ovaj prostor na drugom disku, a Luft se pokreće odatle sa vlastitim fajlovima za pokretanje.
setup-destination-looking = Pregledanje diskova

setup-destination-meet-choice = Pored Windowsa
setup-destination-meet-choice-description = Koristite { $size } koje je Meet Luft napravio pored Windowsa.
setup-destination-meet-drive-choice = Na disku { $drive }
setup-destination-meet-drive-choice-description = Koristite { $size } koje je Meet Luft napravio na disku { $drive }.
setup-destination-alongside-choice = Pored sistema { $windows }
setup-destination-alongside-choice-description = Zadržite Windows i njegove fajlove, a Luftu dajte dio njegovog diska.
setup-destination-whole-choice = Koristi cijeli disk
setup-destination-whole-choice-description = Izbrišite disk i dajte ga cijelog Luftu.
setup-destination-try-choice = Samo isprobaj Luft
setup-destination-custom-choice = Prilagođeno
setup-destination-custom-choice-description = Sami rasporedite particije u aplikaciji Diskovi.

setup-destination-more-options = Više opcija
setup-destination-starting = Pokretanje
setup-destination-install = Instaliraj Luft

## Confirming where Luft goes

setup-confirm-erase-title = Izbrisati { $drive }?
setup-confirm-shrink-title = Smanjiti Windows na { $size }?
setup-confirm-meet-title = Instalirati Luft pored Windowsa?
setup-confirm-meet-drive-title = Instalirati Luft na disk { $drive }?
setup-confirm-free-title = Instalirati Luft u slobodni prostor?
setup-confirm-erase-description = Sve na ovom disku se trajno briše, uključujući druge sisteme i fajlove.
setup-confirm-install-description = Luft odmah počinje s kopiranjem. U međuvremenu možete postaviti svoj račun.
setup-confirm-erase = Izbriši i instaliraj
setup-confirm-install = Instaliraj

## Making room next to Windows

setup-alongside-hint = Prevucite da podijelite disk { $drive } između Windowsa i Lufta. Windows zadržava sve svoje fajlove i nešto prostora za rast.
setup-windows-bitlocker = Windows drži ovaj disk zaključanim pomoću BitLockera, pa Luft na njemu ne može napraviti mjesta. U Windowsu isključite šifriranje uređaja ili smanjite disk u alatu Upravljanje diskovima i odaberite slobodni prostor pod Prilagođeno.
setup-windows-hibernated = Windows je u stanju mirovanja ili je isključen uz Brzo pokretanje, pa njegov disk nije sigurno mijenjati. Pokrenite Windows, držite Shift dok birate Isključi, a zatim ponovo pokrenite Luft.
setup-windows-dirty = Disk Windowsa prvo treba kratku provjeru. Pokrenite Windows, jednom ga ponovo pokrenite, a zatim ponovo pokrenite Luft.
setup-windows-full = Windowsu treba skoro cijeli disk. Oslobodite oko { $size } u Windowsu, a zatim ponovo pokrenite Luft.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Ono što ste spakovali u Windowsu, { $size }, raspakuje se u vaš novi račun.

## Windows options

setup-windows-fast-startup = Isključi Brzo pokretanje u Windowsu
setup-windows-fast-startup-description = Windows se tada potpuno isključuje, pa se zvuk, Wi-Fi i Bluetooth u Luftu pokreću ispočetka, a njegov disk ostaje dostupan.
setup-windows-clock = Tačno vrijeme u oba sistema
setup-windows-bluetooth = Ponesite svoje Bluetooth uređaje
setup-windows-bluetooth-description = { $count ->
    [one] { $count } uređaj uparen u Windowsu radit će u Luftu bez ponovnog uparivanja.
    [few] { $count } uređaja uparena u Windowsu radit će u Luftu bez ponovnog uparivanja.
   *[other] { $count } uređaja uparenih u Windowsu radit će u Luftu bez ponovnog uparivanja.
}

## Choosing a drive

setup-drives-label = Diskovi
setup-drives-none = Nema diska koji Luft može koristiti. Priključite jedan i ponovo pogledajte.
setup-drive-has-systems = Sadrži { $systems }
setup-drive-empty = Prazan
setup-drive-partitions = { $count ->
    [one] Sadrži { $count } particiju
    [few] Sadrži { $count } particije
   *[other] Sadrži { $count } particija
}

## Custom space

setup-custom-open-disks = Otvori Diskove
setup-custom-looking = Pregledanje
setup-custom-look-again = Pogledaj ponovo
setup-custom-free-label = Slobodni prostor
setup-custom-free-space = { $size } slobodnog prostora
setup-custom-on-drive = Na disku { $drive }
setup-custom-none = Napravite najmanje { $size } slobodnog prostora u aplikaciji Diskovi, a zatim ponovo pogledajte. Luft se instalira u prostor koji ostavite slobodnim.

## Connecting to the internet

setup-network-title = Povežite se na internet
setup-network-unavailable = Mreže trenutno nisu dostupne. Možete se povezati kasnije s programske trake.
setup-network-looking = Traženje mreža
setup-network-cable = Povezano kablom
setup-network-show-all = Prikaži sve mreže
setup-network-skip = Preskoči
setup-network-failed = Povezivanje nije uspjelo
setup-network-wrong-password = Pogrešna lozinka
setup-network-connected = Povezano
setup-network-connecting = Povezivanje
setup-network-saved = Sačuvano
setup-network-password = Lozinka
setup-network-join = Poveži

## Account

setup-account-title = Ko koristi ovaj računar?
setup-account-full-name = Vaše ime
setup-account-full-name-example = Meša Selimović
setup-account-user-name = Korisničko ime
setup-account-password = Lozinka
setup-account-repeat = Unesite je ponovo
setup-account-user-name-invalid = Koristite mala slova, brojeve, - i _
setup-account-full-name-invalid = Izostavite zareze i dvotačke
setup-account-mismatch = Lozinke se ne podudaraju

## Installing

setup-finishing-failed-title = Luft nije bilo moguće instalirati
setup-finishing-failed-stick = Računar se i dalje pokreće kao i prije. Možete nastaviti koristiti Luft s USB fleša ili ponovo pokrenuti računar i pokušati ponovo.
setup-finishing-failed-trying = Računar se i dalje pokreće kao i prije. Možete nastaviti koristiti Luft ovako ili ponovo pokrenuti računar i pokušati ponovo.
setup-finishing-use-stick = Koristi Luft s fleša
setup-finishing-keep-trying = Nastavi isprobavati Luft
setup-finishing-installed-title = Luft je instaliran
setup-finishing-restart = Ponovo pokrenite računar da ga počnete koristiti.
setup-finishing-description = Luft se kopira na vaš računar. To traje nekoliko minuta.
setup-finishing-plug-in = Držite računar priključen na napajanje dok se ne završi.
setup-stage-idle = Priprema
setup-stage-preparing = Pravljenje mjesta za Luft
setup-stage-copying = Kopiranje Lufta
setup-stage-waiting = Završavanje
setup-stage-configuring = Postavljanje vašeg računa
setup-stage-finished = Gotovo

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Preuzimanje koda

## Encryption

setup-protect-keep-safe = Čuvajte ovaj ključ za oporavak na sigurnom mjestu, odvojeno od ovog računara. Trebat će vam ako se računar ikada ne bude mogao sam otključati.

## Fingerprint

setup-fingerprint-title = Prijava otiskom prsta
setup-fingerprint-description = Otključajte Luft dodirom umjesto unošenja lozinke. Više prstiju možete dodati kasnije u Postavkama.
setup-fingerprint-which = Koji prst?
setup-fingerprint-another = Dodati još jedan prst?
setup-fingerprint-finger = Prst
setup-fingerprint-no-reader = Čitač otiska prsta ne odgovara. Otisak prsta možete dodati kasnije u Postavkama.
setup-fingerprint-add = Dodaj otisak prsta
setup-fingerprint-choose-another = Odaberi drugi prst

## Done

setup-ready-title = Sve je spremno
setup-ready-done = Vaša radna površina je spremna. Uživajte u Luftu.
setup-ready-start = Počni koristiti Luft
