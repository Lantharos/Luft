## Buttons used across steps

setup-continue = Nadaljuj
setup-back = Nazaj
setup-cancel = Prekliči
setup-not-now = Ne zdaj
setup-try-again = Poskusi znova
setup-restart = Znova zaženi
setup-restart-now = Znova zaženi zdaj
setup-restart-later = Znova zaženi pozneje
setup-saving = Shranjevanje

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Nameščanje Lufta
setup-installing-progress = Nameščanje, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Iskanje
setup-picker-no-match = Ni zadetkov

## Welcome step: language, keyboard and time zone

setup-region-title = Dobrodošli v Luftu
setup-region-language = Jezik
setup-region-keyboard = Tipkovnica
setup-region-time-zone = Časovni pas
setup-region-intro-guessed-computer = Začnimo z nastavitvijo. Te nastavitve smo prevzeli iz računalnika, zato popravite, kar ni prav.
setup-region-intro-guessed = Začnimo z nastavitvijo. Nekaj smo že izpolnili: { $guesses }. Popravite, kar ni prav.
setup-region-guess-from-computer = { $fields } glede na računalnik
setup-region-guess-from-network = { $fields } glede na omrežje
setup-region-field-language = jezik
setup-region-field-keyboard = tipkovnica
setup-region-field-time-zone = časovni pas

## Where Luft goes

setup-destination-choose-title = Kam naj se namesti Luft?
setup-destination-choose-description = Izberite, kako bo Luft umeščen v ta računalnik. Dokler ne potrdite, se nič ne spremeni.
setup-destination-alongside-title = Naredite prostor ob sistemu Windows
setup-destination-alongside-description = Windows se zmanjša, da se naredi prostor za Luft. Vaše datoteke v sistemu Windows ostanejo nespremenjene.
setup-destination-whole-title = Izberite disk
setup-destination-whole-description = Luft zasede celoten disk. Vse na njem se izbriše.
setup-destination-custom-title = Izberite prostor za Luft
setup-destination-custom-description = Diske razporedite po svoje v aplikaciji Diski.
setup-destination-meet-title = Ob sistemu Windows
setup-destination-meet-description = Meet Luft je ta prostor že pripravil, zato Windows ostane povsem nespremenjen.
setup-destination-meet-drive-title = Disk: { $drive }
setup-destination-meet-drive-description = Meet Luft je ta prostor že pripravil na drugem disku, Luft pa se zaganja od tam z lastnimi zagonskimi datotekami.
setup-destination-looking = Pregledovanje diskov

setup-destination-meet-choice = Ob sistemu Windows
setup-destination-meet-choice-description = Uporabite prostor ({ $size }), ki ga je Meet Luft pripravil ob sistemu Windows.
setup-destination-meet-drive-choice = Disk: { $drive }
setup-destination-meet-drive-choice-description = Uporabite prostor ({ $size }), ki ga je Meet Luft pripravil na disku { $drive }.
setup-destination-alongside-choice = Ob sistemu { $windows }
setup-destination-alongside-choice-description = Obdržite Windows in njegove datoteke, Luftu pa namenite del njegovega diska.
setup-destination-whole-choice = Uporabi celoten disk
setup-destination-whole-choice-description = Izbrišite disk in ga v celoti namenite Luftu.
setup-destination-try-choice = Samo preizkusi Luft
setup-destination-custom-choice = Po meri
setup-destination-custom-choice-description = Particije razporedite sami v aplikaciji Diski.

setup-destination-more-options = Več možnosti
setup-destination-starting = Zagon
setup-destination-install = Namesti Luft

## Confirming where Luft goes

setup-confirm-erase-title = Želite izbrisati { $drive }?
setup-confirm-shrink-title = Želite Windows zmanjšati na { $size }?
setup-confirm-meet-title = Želite Luft namestiti ob sistem Windows?
setup-confirm-meet-drive-title = Želite Luft namestiti na disk { $drive }?
setup-confirm-free-title = Želite Luft namestiti v prosti prostor?
setup-confirm-erase-description = Vse na tem disku se trajno izbriše, tudi drugi sistemi in datoteke.
setup-confirm-install-description = Kopiranje se začne takoj. Medtem lahko nastavite svoj račun.
setup-confirm-erase = Izbriši in namesti
setup-confirm-install = Namesti

## Making room next to Windows

setup-alongside-hint = Povlecite, da razdelite { $drive } med Windows in Luft. Windows obdrži vse svoje datoteke in nekaj prostora za rast.
setup-windows-bitlocker = Windows ima ta disk zaklenjen z BitLockerjem, zato Luft na njem ne more narediti prostora. V sistemu Windows izklopite šifriranje naprave ali pa disk zmanjšajte v Upravljanju diskov in prosti prostor izberite pod možnostjo Po meri.
setup-windows-hibernated = Windows je v stanju mirovanja ali je bil zaustavljen s hitrim zagonom, zato njegovega diska ni mogoče varno spremeniti. Zaženite Windows, držite Shift, ko izberete Zaustavitev sistema, nato znova zaženite Luft.
setup-windows-dirty = Disk sistema Windows je treba najprej hitro preveriti. Zaženite Windows, ga enkrat znova zaženite, nato znova zaženite Luft.
setup-windows-full = Windows potrebuje skoraj ves svoj disk. V sistemu Windows sprostite približno { $size }, nato znova zaženite Luft.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Stvari, ki ste jih zapakirali v sistemu Windows ({ $size }), se razpakirajo v vaš novi račun.

## Windows options

setup-windows-fast-startup = Izklopi hitri zagon v sistemu Windows
setup-windows-fast-startup-description = Windows se tako povsem zaustavi, zato se zvok, Wi-Fi in Bluetooth v Luftu zaženejo na novo, njegov disk pa ostane dostopen.
setup-windows-clock = Ohrani pravilno uro v obeh sistemih
setup-windows-bluetooth = Prenesi naprave Bluetooth
setup-windows-bluetooth-description = { $count ->
    [one] { $count } naprava, seznanjena v sistemu Windows, bo v Luftu delovala brez vnovičnega seznanjanja.
    [two] { $count } napravi, seznanjeni v sistemu Windows, bosta v Luftu delovali brez vnovičnega seznanjanja.
    [few] { $count } naprave, seznanjene v sistemu Windows, bodo v Luftu delovale brez vnovičnega seznanjanja.
   *[other] { $count } naprav, seznanjenih v sistemu Windows, bo v Luftu delovalo brez vnovičnega seznanjanja.
}

## Choosing a drive

setup-drives-label = Diski
setup-drives-none = Ni diska, ki bi ga Luft lahko uporabil. Priključite disk in poglejte znova.
setup-drive-has-systems = Na njem je { $systems }
setup-drive-empty = Prazen
setup-drive-partitions = { $count ->
    [one] Ima { $count } particijo
    [two] Ima { $count } particiji
    [few] Ima { $count } particije
   *[other] Ima { $count } particij
}

## Custom space

setup-custom-open-disks = Odpri Diske
setup-custom-looking = Iskanje
setup-custom-look-again = Poglej znova
setup-custom-free-label = Prosti prostor
setup-custom-free-space = Prosti prostor: { $size }
setup-custom-on-drive = Disk: { $drive }
setup-custom-none = V aplikaciji Diski sprostite vsaj { $size } prostora, nato poglejte znova. Luft se namesti v prostor, ki ga pustite prostega.

## Connecting to the internet

setup-network-title = Povežite se z internetom
setup-network-unavailable = Omrežja trenutno niso na voljo. Povežete se lahko pozneje prek opravilne vrstice.
setup-network-looking = Iskanje omrežij
setup-network-cable = Povezano s kablom
setup-network-show-all = Pokaži vsa omrežja
setup-network-skip = Preskoči
setup-network-failed = Povezava ni uspela
setup-network-wrong-password = Napačno geslo
setup-network-connected = Povezano
setup-network-connecting = Povezovanje
setup-network-saved = Shranjeno
setup-network-password = Geslo
setup-network-join = Poveži

## Account

setup-account-title = Kdo uporablja ta računalnik?
setup-account-full-name = Vaše ime
setup-account-full-name-example = France Prešeren
setup-account-user-name = Uporabniško ime
setup-account-password = Geslo
setup-account-repeat = Vnesite ga znova
setup-account-user-name-invalid = Uporabite male črke, številke, - in _
setup-account-full-name-invalid = Brez vejic in dvopičij
setup-account-mismatch = Gesli se ne ujemata

## Installing

setup-finishing-failed-title = Lufta ni bilo mogoče namestiti
setup-finishing-failed-stick = Računalnik se še vedno zaganja tako kot prej. Luft lahko še naprej uporabljate s ključka USB ali pa ga znova zaženete in poskusite znova.
setup-finishing-failed-trying = Računalnik se še vedno zaganja tako kot prej. Luft lahko še naprej uporabljate takšnega, kot je zdaj, ali pa ga znova zaženete in poskusite znova.
setup-finishing-use-stick = Uporabljaj Luft s ključka
setup-finishing-keep-trying = Še naprej preizkušaj Luft
setup-finishing-installed-title = Luft je nameščen
setup-finishing-restart = Za začetek uporabe znova zaženite računalnik.
setup-finishing-description = Luft se kopira v vaš računalnik. To traja nekaj minut.
setup-finishing-plug-in = Računalnik naj bo priključen na napajanje, dokler se to ne konča.
setup-stage-idle = Priprava
setup-stage-preparing = Ustvarjanje prostora za Luft
setup-stage-copying = Kopiranje Lufta
setup-stage-waiting = Zaključevanje
setup-stage-configuring = Nastavljanje vašega računa
setup-stage-finished = Končano

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Pridobivanje kode

## Encryption

setup-protect-keep-safe = Ta obnovitveni ključ shranite na varno mesto, ločeno od tega računalnika. Potrebovali ga boste, če se računalnik kdaj ne bo mogel odkleniti sam.

## Fingerprint

setup-fingerprint-title = Prijava s prstom
setup-fingerprint-description = Luft odklenite z dotikom, namesto da vnašate geslo. Več prstov lahko pozneje dodate v Nastavitvah.
setup-fingerprint-which = Kateri prst?
setup-fingerprint-another = Želite dodati še en prst?
setup-fingerprint-finger = Prst
setup-fingerprint-no-reader = Bralnik prstnih odtisov se ne odziva. Prstni odtis lahko pozneje dodate v Nastavitvah.
setup-fingerprint-add = Dodaj prstni odtis
setup-fingerprint-choose-another = Izberi drug prst

## Done

setup-ready-title = Vse je pripravljeno
setup-ready-done = Vaše namizje je pripravljeno. Uživajte v Luftu.
setup-ready-start = Začni uporabljati Luft
