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

setup-installing-label = Instaliranje sistema Luft
setup-installing-progress = Instaliranje, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Pretraga
setup-picker-no-match = Ništa se ne poklapa

## Welcome step: language, keyboard and time zone

setup-region-title = Dobro došli u Luft
setup-region-language = Jezik
setup-region-keyboard = Tastatura
setup-region-time-zone = Vremenska zona
setup-region-intro-guessed-computer = Hajde da podesimo računar. Ovo smo pretpostavili na osnovu računara, pa promenite ono što ne odgovara.
setup-region-intro-guessed = Hajde da podesimo računar. Pretpostavili smo { $guesses }, pa promenite ono što ne odgovara.
setup-region-guess-from-computer = { $fields } na osnovu računara
setup-region-guess-from-network = { $fields } na osnovu mreže
setup-region-field-language = jezik
setup-region-field-keyboard = tastaturu
setup-region-field-time-zone = vremensku zonu

## Where Luft goes

setup-destination-choose-title = Gde da se instalira Luft?
setup-destination-choose-description = Izaberite kako će Luft biti smešten na ovom računaru. Ništa se ne menja dok ne potvrdite.
setup-destination-alongside-title = Napravite mesta pored sistema Windows
setup-destination-alongside-description = Windows se smanjuje da bi bilo mesta za Luft. Vaše datoteke u sistemu Windows ostaju netaknute.
setup-destination-whole-title = Izaberite disk
setup-destination-whole-description = Luft zauzima ceo disk. Sve na njemu se briše.
setup-destination-custom-title = Izaberite prostor za Luft
setup-destination-custom-description = Rasporedite diskove po svom u aplikaciji Diskovi.
setup-destination-meet-title = Pored sistema Windows
setup-destination-meet-description = Aplikacija Meet Luft je već napravila mesto, pa Windows ostaje onakav kakav je.
setup-destination-meet-drive-title = Na disku { $drive }
setup-destination-meet-drive-description = Aplikacija Meet Luft je već napravila mesto na drugom disku, a Luft se pokreće odatle sa sopstvenim datotekama za pokretanje.
setup-destination-looking = Pregledanje diskova

setup-destination-meet-choice = Pored sistema Windows
setup-destination-meet-choice-description = Prostor od { $size } koji je aplikacija Meet Luft napravila pored sistema Windows.
setup-destination-meet-drive-choice = Na disku { $drive }
setup-destination-meet-drive-choice-description = Prostor od { $size } koji je aplikacija Meet Luft napravila na disku { $drive }.
setup-destination-alongside-choice = Pored sistema { $windows }
setup-destination-alongside-choice-description = Windows i njegove datoteke ostaju, a Luft dobija deo njegovog diska.
setup-destination-whole-choice = Koristi ceo disk
setup-destination-whole-choice-description = Disk se briše i ceo se predaje sistemu Luft.
setup-destination-try-choice = Samo isprobaj Luft
setup-destination-custom-choice = Prilagođeno
setup-destination-custom-choice-description = Sami rasporedite particije u aplikaciji Diskovi.

setup-destination-more-options = Više opcija
setup-destination-starting = Pokretanje
setup-destination-install = Instaliraj Luft

## Confirming where Luft goes

setup-confirm-erase-title = Izbrisati disk { $drive }?
setup-confirm-shrink-title = Smanjiti Windows na { $size }?
setup-confirm-meet-title = Instalirati Luft pored sistema Windows?
setup-confirm-meet-drive-title = Instalirati Luft na disk { $drive }?
setup-confirm-free-title = Instalirati Luft u slobodan prostor?
setup-confirm-erase-description = Sve na ovom disku se trajno briše, uključujući druge sisteme i datoteke.
setup-confirm-install-description = Luft odmah počinje kopiranje. Dok radi, možete da podesite nalog.
setup-confirm-erase = Izbriši i instaliraj
setup-confirm-install = Instaliraj

## Making room next to Windows

setup-alongside-hint = Prevucite da biste podelili disk { $drive } između sistema Windows i Luft. Windows zadržava sve svoje datoteke i nešto prostora za rast.
setup-windows-bitlocker = Windows drži ovaj disk zaključan šifrovanjem BitLocker, pa Luft na njemu ne može da napravi mesta. U sistemu Windows isključite šifrovanje uređaja ili smanjite disk u Upravljanju diskovima i izaberite slobodan prostor pod Prilagođeno.
setup-windows-hibernated = Windows je u stanju spavanja ili je isključen uz Brzo pokretanje, pa njegov disk ne može bezbedno da se menja. Pokrenite Windows, držite Shift dok birate Isključi, pa opet pokrenite Luft.
setup-windows-dirty = Disk sistema Windows prvo treba kratko da se proveri. Pokrenite Windows, jednom ga ponovo pokrenite, pa opet pokrenite Luft.
setup-windows-full = Sistemu Windows treba skoro ceo njegov disk. Oslobodite oko { $size } u sistemu Windows, pa opet pokrenite Luft.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Stvari koje ste spakovali u sistemu Windows, { $size }, raspakuju se u vaš novi nalog.

## Windows options

setup-windows-fast-startup = Isključi Brzo pokretanje u sistemu Windows
setup-windows-fast-startup-description = Windows će se tada potpuno gasiti, pa zvuk, Wi-Fi i Bluetooth u sistemu Luft kreću iz početka, a njegov disk ostaje dostupan.
setup-windows-clock = Tačno vreme u oba sistema
setup-windows-bluetooth = Prenesi Bluetooth uređaje
setup-windows-bluetooth-description = { $count ->
    [one] { $count } uređaj uparen u sistemu Windows radiće u sistemu Luft bez ponovnog uparivanja.
    [few] { $count } uređaja uparena u sistemu Windows radiće u sistemu Luft bez ponovnog uparivanja.
   *[other] { $count } uređaja uparenih u sistemu Windows radiće u sistemu Luft bez ponovnog uparivanja.
}

## Choosing a drive

setup-drives-label = Diskovi
setup-drives-none = Nema diska koji Luft može da koristi. Povežite disk i potražite ponovo.
setup-drive-has-systems = Ima { $systems }
setup-drive-empty = Prazan
setup-drive-partitions = { $count ->
    [one] Ima { $count } particiju
    [few] Ima { $count } particije
   *[other] Ima { $count } particija
}

## Custom space

setup-custom-open-disks = Otvori Diskove
setup-custom-looking = Traženje
setup-custom-look-again = Potraži ponovo
setup-custom-free-label = Slobodan prostor
setup-custom-free-space = { $size } slobodnog prostora
setup-custom-on-drive = Na disku { $drive }
setup-custom-none = Napravite bar { $size } slobodnog prostora u aplikaciji Diskovi, pa potražite ponovo. Luft se instalira u prostor koji ostavite slobodnim.

## Connecting to the internet

setup-network-title = Povežite se na internet
setup-network-unavailable = Mreže trenutno nisu dostupne. Možete se povezati kasnije sa trake zadataka.
setup-network-looking = Traženje mreža
setup-network-cable = Povezano kablom
setup-network-show-all = Prikaži sve mreže
setup-network-skip = Preskoči
setup-network-failed = Povezivanje nije uspelo
setup-network-wrong-password = Pogrešna lozinka
setup-network-connected = Povezano
setup-network-connecting = Povezivanje
setup-network-saved = Sačuvano
setup-network-password = Lozinka
setup-network-join = Poveži

## Account

setup-account-title = Ko koristi ovaj računar?
setup-account-full-name = Vaše ime
setup-account-full-name-example = Nikola Tesla
setup-account-user-name = Korisničko ime
setup-account-password = Lozinka
setup-account-repeat = Unesite je ponovo
setup-account-user-name-invalid = Koristite mala latinična slova, brojeve, - i _
setup-account-full-name-invalid = Izostavite zareze i dvotačke
setup-account-mismatch = Lozinke se ne poklapaju

## Installing

setup-finishing-failed-title = Luft nije mogao da se instalira
setup-finishing-failed-stick = Računar se i dalje pokreće kao i ranije. Možete da nastavite da koristite Luft sa USB fleša ili da ponovo pokrenete računar i pokušate opet.
setup-finishing-failed-trying = Računar se i dalje pokreće kao i ranije. Možete da nastavite da koristite Luft ovakav kakav je sada ili da ponovo pokrenete računar i pokušate opet.
setup-finishing-use-stick = Koristi Luft sa fleša
setup-finishing-keep-trying = Nastavi sa isprobavanjem
setup-finishing-installed-title = Luft je instaliran
setup-finishing-restart = Ponovo pokrenite računar da biste počeli da koristite Luft.
setup-finishing-description = Luft se kopira na računar. To traje nekoliko minuta.
setup-finishing-plug-in = Držite računar priključen na struju dok se ne završi.
setup-stage-idle = Priprema
setup-stage-preparing = Pravljenje mesta za Luft
setup-stage-copying = Kopiranje sistema Luft
setup-stage-waiting = Završavanje
setup-stage-configuring = Podešavanje vašeg naloga
setup-stage-finished = Gotovo

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Pribavljanje koda

## Encryption

setup-protect-keep-safe = Čuvajte ovaj ključ za oporavak na sigurnom mestu, dalje od ovog računara. Biće vam potreban ako se računar ikada ne otključa sam.

## Fingerprint

setup-fingerprint-title = Prijavljujte se otiskom prsta
setup-fingerprint-description = Otključajte Luft dodirom umesto unošenja lozinke. Kasnije možete da dodate još prstiju u Podešavanjima.
setup-fingerprint-which = Koji prst?
setup-fingerprint-another = Dodati još jedan prst?
setup-fingerprint-finger = Prst
setup-fingerprint-no-reader = Čitač otisaka prstiju ne odgovara. Otisak prsta možete da dodate kasnije u Podešavanjima.
setup-fingerprint-add = Dodaj otisak prsta
setup-fingerprint-choose-another = Izaberi drugi prst

## Done

setup-ready-title = Sve je spremno
setup-ready-done = Radna površina je spremna. Uživajte u sistemu Luft.
setup-ready-start = Počni da koristiš Luft
