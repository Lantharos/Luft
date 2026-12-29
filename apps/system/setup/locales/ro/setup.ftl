## Buttons used across steps

setup-continue = Continuă
setup-back = Înapoi
setup-cancel = Anulează
setup-not-now = Nu acum
setup-try-again = Încearcă din nou
setup-restart = Repornește
setup-restart-now = Repornește acum
setup-restart-later = Repornește mai târziu
setup-saving = Se salvează

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Se instalează Luft
setup-installing-progress = Se instalează, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Caută
setup-picker-no-match = Nicio potrivire

## Welcome step: language, keyboard and time zone

setup-region-title = Bun venit în Luft
setup-region-language = Limbă
setup-region-keyboard = Tastatură
setup-region-time-zone = Fus orar
setup-region-intro-guessed-computer = Să începem configurarea. Le-am dedus de pe computer, așa că modificați ce nu este corect.
setup-region-intro-guessed = Să începem configurarea. Am dedus { $guesses }, așa că modificați ce nu este corect.
setup-region-guess-from-computer = { $fields } de pe computer
setup-region-guess-from-network = { $fields } din rețea
setup-region-field-language = limba
setup-region-field-keyboard = tastatura
setup-region-field-time-zone = fusul orar

## Where Luft goes

setup-destination-choose-title = Unde să fie instalat Luft?
setup-destination-choose-description = Alegeți cum își face loc Luft pe acest computer. Nu se schimbă nimic până nu confirmați.
setup-destination-alongside-title = Faceți loc lângă Windows
setup-destination-alongside-description = Windows se micșorează pentru a face loc sistemului Luft. Fișierele din Windows rămân neschimbate.
setup-destination-whole-title = Alegeți o unitate
setup-destination-whole-description = Luft ocupă întreaga unitate. Tot ce se află pe ea se șterge.
setup-destination-custom-title = Alegeți spațiul pentru Luft
setup-destination-custom-description = Folosiți Discuri pentru a aranja unitățile cum doriți.
setup-destination-meet-title = Lângă Windows
setup-destination-meet-description = Meet Luft a făcut deja acest loc, așa că Windows rămâne exact cum este.
setup-destination-meet-drive-title = Pe { $drive }
setup-destination-meet-drive-description = Meet Luft a făcut deja acest loc pe alt disc, iar Luft pornește de acolo cu propriile fișiere de pornire.
setup-destination-looking = Se analizează unitățile

setup-destination-meet-choice = Alături de Windows
setup-destination-meet-choice-description = Folosiți spațiul de { $size } pregătit de Meet Luft lângă Windows.
setup-destination-meet-drive-choice = Pe { $drive }
setup-destination-meet-drive-choice-description = Folosiți spațiul de { $size } pregătit de Meet Luft pe { $drive }.
setup-destination-alongside-choice = Alături de { $windows }
setup-destination-alongside-choice-description = Păstrați Windows și fișierele lui și dați sistemului Luft o parte din unitate.
setup-destination-whole-choice = Folosește o unitate întreagă
setup-destination-whole-choice-description = Ștergeți o unitate și dați-o în întregime sistemului Luft.
setup-destination-try-choice = Doar încearcă Luft
setup-destination-custom-choice = Personalizat
setup-destination-custom-choice-description = Aranjați manual partițiile în Discuri.

setup-destination-more-options = Mai multe opțiuni
setup-destination-starting = Se pornește
setup-destination-install = Instalează Luft

## Confirming where Luft goes

setup-confirm-erase-title = Ștergeți { $drive }?
setup-confirm-shrink-title = Micșorați Windows la { $size }?
setup-confirm-meet-title = Instalați Luft lângă Windows?
setup-confirm-meet-drive-title = Instalați Luft pe { $drive }?
setup-confirm-free-title = Instalați Luft în spațiul liber?
setup-confirm-erase-description = Tot ce se află pe această unitate se șterge definitiv, inclusiv alte sisteme și fișiere.
setup-confirm-install-description = Copierea începe imediat. Între timp puteți configura contul.
setup-confirm-erase = Șterge și instalează
setup-confirm-install = Instalează

## Making room next to Windows

setup-alongside-hint = Trageți pentru a împărți { $drive } între Windows și Luft. Windows își păstrează toate fișierele și ceva spațiu pentru mai târziu.
setup-windows-bitlocker = Windows ține această unitate blocată cu BitLocker, așa că Luft nu poate face loc pe ea. În Windows, dezactivați criptarea dispozitivului sau micșorați unitatea în Gestionare disc și alegeți spațiul liber la Personalizat.
setup-windows-hibernated = Windows este în repaus sau a fost oprit cu Pornire rapidă, așa că unitatea lui nu poate fi modificată în siguranță. Porniți Windows, țineți apăsat Shift în timp ce alegeți Închidere, apoi porniți din nou Luft.
setup-windows-dirty = Unitatea Windows trebuie mai întâi verificată rapid. Porniți Windows, reporniți-l o dată, apoi porniți din nou Luft.
setup-windows-full = Windows are nevoie de aproape toată unitatea. Eliberați aproximativ { $size } în Windows, apoi porniți din nou Luft.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Ce ați împachetat în Windows ({ $size }) se despachetează în noul cont.

## Windows options

setup-windows-fast-startup = Dezactivează Pornire rapidă în Windows
setup-windows-fast-startup-description = Windows se va opri complet, așa că sunetul, Wi-Fi și Bluetooth pornesc curat în Luft, iar unitatea lui rămâne accesibilă.
setup-windows-clock = Ora corectă în ambele sisteme
setup-windows-bluetooth = Păstrează dispozitivele Bluetooth
setup-windows-bluetooth-description = { $count ->
    [one] { $count } dispozitiv asociat în Windows va funcționa în Luft fără o nouă asociere.
    [few] { $count } dispozitive asociate în Windows vor funcționa în Luft fără o nouă asociere.
   *[other] { $count } de dispozitive asociate în Windows vor funcționa în Luft fără o nouă asociere.
}

## Choosing a drive

setup-drives-label = Unități
setup-drives-none = Nu există nicio unitate pe care Luft să o poată folosi. Conectați una și căutați din nou.
setup-drive-has-systems = Conține { $systems }
setup-drive-empty = Goală
setup-drive-partitions = { $count ->
    [one] { $count } partiție
    [few] { $count } partiții
   *[other] { $count } de partiții
}

## Custom space

setup-custom-open-disks = Deschide Discuri
setup-custom-looking = Se caută
setup-custom-look-again = Caută din nou
setup-custom-free-label = Spațiu liber
setup-custom-free-space = Spațiu liber: { $size }
setup-custom-on-drive = Pe { $drive }
setup-custom-none = Eliberați cel puțin { $size } în Discuri, apoi căutați din nou. Luft se instalează în spațiul lăsat liber.

## Connecting to the internet

setup-network-title = Conectați-vă la internet
setup-network-unavailable = Rețelele nu sunt disponibile momentan. Vă puteți conecta mai târziu din panou.
setup-network-looking = Se caută rețele
setup-network-cable = Conectat prin cablu
setup-network-show-all = Afișează toate rețelele
setup-network-skip = Omite
setup-network-failed = Conectarea nu a reușit
setup-network-wrong-password = Parolă greșită
setup-network-connected = Conectat
setup-network-connecting = Se conectează
setup-network-saved = Salvată
setup-network-password = Parolă
setup-network-join = Conectează

## Account

setup-account-title = Cine folosește acest computer?
setup-account-full-name = Numele
setup-account-full-name-example = Ana Aslan
setup-account-user-name = Nume de utilizator
setup-account-password = Parolă
setup-account-repeat = Introduceți-o din nou
setup-account-user-name-invalid = Folosiți litere mici, cifre, - și _
setup-account-full-name-invalid = Nu folosiți virgule sau două puncte
setup-account-mismatch = Parolele nu se potrivesc

## Installing

setup-finishing-failed-title = Luft nu a putut fi instalat
setup-finishing-failed-stick = Computerul pornește în continuare ca înainte. Puteți folosi Luft în continuare de pe stickul USB sau puteți reporni și încerca din nou.
setup-finishing-failed-trying = Computerul pornește în continuare ca înainte. Puteți folosi Luft în continuare așa cum este acum sau puteți reporni și încerca din nou.
setup-finishing-use-stick = Folosește Luft de pe stick
setup-finishing-keep-trying = Continuă să încerci Luft
setup-finishing-installed-title = Luft este instalat
setup-finishing-restart = Reporniți pentru a începe să îl folosiți.
setup-finishing-description = Luft se copiază pe computer. Durează câteva minute.
setup-finishing-plug-in = Țineți computerul conectat la priză până la final.
setup-stage-idle = Se pregătește
setup-stage-preparing = Se face loc pentru Luft
setup-stage-copying = Se copiază Luft
setup-stage-waiting = Se finalizează
setup-stage-configuring = Se configurează contul
setup-stage-finished = Gata

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Se obține codul

## Encryption

setup-protect-keep-safe = Păstrați această cheie de recuperare într-un loc sigur, departe de acest computer. Veți avea nevoie de ea dacă computerul nu se mai poate debloca singur.

## Fingerprint

setup-fingerprint-title = Conectați-vă cu amprenta
setup-fingerprint-description = Deblocați Luft cu o atingere în loc să tastați parola. Puteți adăuga alte degete mai târziu în Setări.
setup-fingerprint-which = Care deget?
setup-fingerprint-another = Adăugați alt deget?
setup-fingerprint-finger = Deget
setup-fingerprint-no-reader = Cititorul de amprente nu răspunde. Puteți adăuga o amprentă mai târziu în Setări.
setup-fingerprint-add = Adaugă amprenta
setup-fingerprint-choose-another = Alege alt deget

## Done

setup-ready-title = Totul este gata
setup-ready-done = Desktopul este gata. Bucurați-vă de Luft.
setup-ready-start = Începe să folosești Luft
