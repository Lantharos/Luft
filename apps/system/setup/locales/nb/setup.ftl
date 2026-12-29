## Buttons used across steps

setup-continue = Fortsett
setup-back = Tilbake
setup-cancel = Avbryt
setup-not-now = Ikke nå
setup-try-again = Prøv igjen
setup-restart = Start på nytt
setup-restart-now = Start på nytt nå
setup-restart-later = Start på nytt senere
setup-saving = Lagrer

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Installerer Luft
setup-installing-progress = Installerer, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Søk
setup-picker-no-match = Ingen treff

## Welcome step: language, keyboard and time zone

setup-region-title = Velkommen til Luft
setup-region-language = Språk
setup-region-keyboard = Tastatur
setup-region-time-zone = Tidssone
setup-region-intro-guessed-computer = La oss sette deg i gang. Vi har gjettet disse ut fra datamaskinen, så endre det som ikke stemmer.
setup-region-intro-guessed = La oss sette deg i gang. Vi har gjettet { $guesses }, så endre det som ikke stemmer.
setup-region-guess-from-computer = { $fields } ut fra datamaskinen
setup-region-guess-from-network = { $fields } ut fra nettverket
setup-region-field-language = språket
setup-region-field-keyboard = tastaturet
setup-region-field-time-zone = tidssonen

## Where Luft goes

setup-destination-choose-title = Hvor skal Luft installeres?
setup-destination-choose-description = Velg hvordan Luft skal få plass på denne datamaskinen. Ingenting endres før du bekrefter.
setup-destination-alongside-title = Lag plass ved siden av Windows
setup-destination-alongside-description = Windows blir mindre for å gi plass til Luft. Filene dine i Windows forblir som de er.
setup-destination-whole-title = Velg en disk
setup-destination-whole-description = Luft tar over hele disken. Alt på den slettes.
setup-destination-custom-title = Velg plassen til Luft
setup-destination-custom-description = Bruk Disker til å ordne diskene slik du vil.
setup-destination-meet-title = Ved siden av Windows
setup-destination-meet-description = Meet Luft har allerede laget plass, så Windows forblir akkurat som det er.
setup-destination-meet-drive-title = På { $drive }
setup-destination-meet-drive-description = Meet Luft har allerede laget plass på en annen disk, og Luft starter derfra med egne oppstartsfiler.
setup-destination-looking = Ser på diskene dine

setup-destination-meet-choice = Ved siden av Windows
setup-destination-meet-choice-description = Bruk de { $size } som Meet Luft laget ved siden av Windows.
setup-destination-meet-drive-choice = På { $drive }
setup-destination-meet-drive-choice-description = Bruk de { $size } som Meet Luft laget på { $drive }.
setup-destination-alongside-choice = Ved siden av { $windows }
setup-destination-alongside-choice-description = Behold Windows og filene dine der, og gi Luft en del av disken.
setup-destination-whole-choice = Bruk en hel disk
setup-destination-whole-choice-description = Slett en disk, og gi hele den til Luft.
setup-destination-try-choice = Bare prøv Luft
setup-destination-custom-choice = Egendefinert
setup-destination-custom-choice-description = Ordne partisjonene selv i Disker.

setup-destination-more-options = Flere alternativer
setup-destination-starting = Starter
setup-destination-install = Installer Luft

## Confirming where Luft goes

setup-confirm-erase-title = Vil du slette { $drive }?
setup-confirm-shrink-title = Vil du krympe Windows til { $size }?
setup-confirm-meet-title = Vil du installere Luft ved siden av Windows?
setup-confirm-meet-drive-title = Vil du installere Luft på { $drive }?
setup-confirm-free-title = Vil du installere Luft på den ledige plassen?
setup-confirm-erase-description = Alt på denne disken slettes for godt, også andre systemer og filer.
setup-confirm-install-description = Luft begynner å kopiere med en gang. Du kan konfigurere kontoen din mens det pågår.
setup-confirm-erase = Slett og installer
setup-confirm-install = Installer

## Making room next to Windows

setup-alongside-hint = Dra for å dele { $drive } mellom Windows og Luft. Windows beholder alle filene sine og litt plass til å vokse.
setup-windows-bitlocker = Windows holder denne disken låst med BitLocker, så Luft kan ikke lage plass på den. Slå av enhetskryptering i Windows, eller krymp disken i Diskbehandling og velg den ledige plassen under Egendefinert.
setup-windows-hibernated = Windows er i dvalemodus eller ble slått av med rask oppstart, så disken kan ikke endres trygt. Start Windows, hold nede Skift mens du velger Slå av, og start Luft igjen.
setup-windows-dirty = Windows-disken må sjekkes raskt først. Start Windows, start det på nytt én gang, og start Luft igjen.
setup-windows-full = Windows trenger nesten hele disken sin. Frigjør omtrent { $size } i Windows, og start Luft igjen.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Det du pakket i Windows, { $size }, pakkes ut i den nye kontoen din.

## Windows options

setup-windows-fast-startup = Slå av rask oppstart i Windows
setup-windows-fast-startup-description = Da slår Windows seg helt av, så lyd, wifi og Bluetooth starter på nytt i Luft, og disken forblir tilgjengelig.
setup-windows-clock = Hold klokken riktig i begge
setup-windows-bluetooth = Ta med Bluetooth-enhetene dine
setup-windows-bluetooth-description = { $count ->
    [one] { $count } enhet som er sammenkoblet i Windows, virker i Luft uten ny sammenkobling.
   *[other] { $count } enheter som er sammenkoblet i Windows, virker i Luft uten ny sammenkobling.
}

## Choosing a drive

setup-drives-label = Disker
setup-drives-none = Det finnes ingen disk Luft kan bruke. Koble til en, og se etter igjen.
setup-drive-has-systems = Har { $systems }
setup-drive-empty = Tom
setup-drive-partitions = { $count ->
    [one] Har { $count } partisjon
   *[other] Har { $count } partisjoner
}

## Custom space

setup-custom-open-disks = Åpne Disker
setup-custom-looking = Ser etter
setup-custom-look-again = Se etter igjen
setup-custom-free-label = Ledig plass
setup-custom-free-space = { $size } ledig plass
setup-custom-on-drive = På { $drive }
setup-custom-none = Lag minst { $size } ledig plass i Disker, og se etter igjen. Luft installeres på den ledige plassen du lar være igjen.

## Connecting to the internet

setup-network-title = Koble til internett
setup-network-unavailable = Nettverk er ikke tilgjengelig akkurat nå. Du kan koble til senere fra panelet.
setup-network-looking = Ser etter nettverk
setup-network-cable = Tilkoblet med kabel
setup-network-show-all = Vis alle nettverk
setup-network-skip = Hopp over
setup-network-failed = Kunne ikke koble til
setup-network-wrong-password = Feil passord
setup-network-connected = Tilkoblet
setup-network-connecting = Kobler til
setup-network-saved = Lagret
setup-network-password = Passord
setup-network-join = Koble til

## Account

setup-account-title = Hvem bruker denne datamaskinen?
setup-account-full-name = Navnet ditt
setup-account-full-name-example = Kari Nordmann
setup-account-user-name = Brukernavn
setup-account-password = Passord
setup-account-repeat = Skriv det inn igjen
setup-account-user-name-invalid = Bruk små bokstaver, tall, - og _
setup-account-full-name-invalid = Ikke bruk komma eller kolon
setup-account-mismatch = Passordene er ikke like

## Installing

setup-finishing-failed-title = Luft kunne ikke installeres
setup-finishing-failed-stick = Datamaskinen starter fortsatt som før. Du kan fortsette å bruke Luft fra minnepinnen, eller starte på nytt og prøve igjen.
setup-finishing-failed-trying = Datamaskinen starter fortsatt som før. Du kan fortsette å bruke Luft slik det er nå, eller starte på nytt og prøve igjen.
setup-finishing-use-stick = Bruk Luft fra minnepinnen
setup-finishing-keep-trying = Fortsett å prøve Luft
setup-finishing-installed-title = Luft er installert
setup-finishing-restart = Start på nytt for å ta det i bruk.
setup-finishing-description = Luft kopieres til datamaskinen. Dette tar noen minutter.
setup-finishing-plug-in = La datamaskinen være koblet til strøm til det er ferdig.
setup-stage-idle = Gjør klar
setup-stage-preparing = Lager plass til Luft
setup-stage-copying = Kopierer Luft
setup-stage-waiting = Gjør ferdig
setup-stage-configuring = Konfigurerer kontoen din
setup-stage-finished = Ferdig

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Henter koden din

## Encryption

setup-protect-keep-safe = Oppbevar denne gjenopprettingsnøkkelen et trygt sted, borte fra datamaskinen. Du trenger den hvis datamaskinen en gang ikke kan låse seg opp selv.

## Fingerprint

setup-fingerprint-title = Logg inn med fingeren
setup-fingerprint-description = Lås opp Luft med et trykk i stedet for å skrive passordet. Du kan legge til flere fingre senere i Innstillinger.
setup-fingerprint-which = Hvilken finger?
setup-fingerprint-another = Vil du legge til en finger til?
setup-fingerprint-finger = Finger
setup-fingerprint-no-reader = Fingeravtrykkleseren svarer ikke. Du kan legge til et fingeravtrykk senere i Innstillinger.
setup-fingerprint-add = Legg til fingeravtrykk
setup-fingerprint-choose-another = Velg en annen finger

## Done

setup-ready-title = Alt er klart
setup-ready-done = Skrivebordet ditt er klart. Kos deg med Luft.
setup-ready-start = Begynn å bruke Luft
