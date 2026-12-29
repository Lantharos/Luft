## Shared buttons

settings-protection-cancel = Avbryt
settings-protection-close = Lukk
settings-protection-restart = Start på nytt
settings-protection-remove = Fjern
settings-protection-turn-on = Slå på
settings-protection-set-up = Konfigurer

## Privacy: screen lock

settings-privacy-screen-lock = Skjermlås
settings-privacy-screen-off = Skjermen slås av
settings-privacy-screen-off-never = Aldri
settings-privacy-lock-when-off = Lås skjermen når den slås av
settings-privacy-lock-after = Lås etter
settings-privacy-lock-after-hint = Hvor lenge det skal ventes etter at skjermen er slått av
settings-privacy-lock-immediately = Med en gang

## Privacy: location, camera and microphone

settings-privacy-app-access = Apptilgang
settings-privacy-location-services = Posisjonstjenester
settings-privacy-location-services-hint = Lar apper finne ut hvor du er, for kart, vær og tidssoner
settings-privacy-camera-allow = Tillat at apper bruker kameraet
settings-privacy-microphone-allow = Tillat at apper bruker mikrofonen

## Privacy: file history

settings-privacy-file-history = Filhistorikk
settings-privacy-remember-files = Husk nylig brukte filer
settings-privacy-keep-history = Behold historikk i
settings-privacy-keep-forever = For alltid
settings-privacy-clear-history = Tøm historikk
settings-privacy-clear = Tøm
settings-privacy-clear-title = Vil du tømme filhistorikken?
settings-privacy-clear-description = Apper viser ikke lenger filene du har åpnet nylig. Selve filene blir der de er.

## Privacy: trash and temporary files

settings-privacy-cleanup = Papirkurv og midlertidige filer
settings-privacy-empty-trash = Tøm papirkurven automatisk
settings-privacy-delete-temp = Slett midlertidige filer automatisk
settings-privacy-delete-temp-hint = Filene dine i midlertidige mapper som ikke har vært brukt på en stund
settings-privacy-delete-after = Slett etter

## Security: summary at the top of the page

settings-security-protections = Beskyttelser
settings-security-protected = Enheten din er beskyttet
settings-security-could-be-safer = Enheten din kunne vært tryggere
settings-security-not-encrypted-description = Disken er ikke kryptert, så alle som tar den ut, kan lese filene dine.
settings-security-firmware-ready-description = Fastvareoppdateringer for maskinvaren din er klare i Oppdateringer.
settings-security-encrypted-secure-boot = Disken din er kryptert, og Secure Boot kontrollerer hvordan den starter.
settings-security-encrypted = Disken din er kryptert.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Bare klarert programvare kan starte denne datamaskinen
settings-security-chip = Sikkerhetsbrikke
settings-security-chip-description = Holder nøkler trygge og kontrollerer hvordan denne datamaskinen startet
settings-firmware-updates-ready = Fastvareoppdateringer er klare
settings-firmware-updates-count = { $count ->
    [one] { $count } oppdatering for maskinvaren din i Oppdateringer
   *[other] { $count } oppdateringer for maskinvaren din i Oppdateringer
}

## Security: signed startup

settings-security-signed-startup = Signert oppstart
settings-security-signed-startup-on = Oppstartsmenyen og systemet er signert for denne datamaskinen
settings-security-signed-startup-purpose = Lar bare programvare som er signert for denne datamaskinen, starte den
settings-security-signed-startup-restart = Tas i bruk når du starter på nytt
settings-security-try-again = Prøv igjen

## Security: games with anti-cheat

settings-security-anti-cheat = Spill med juksebeskyttelse
settings-security-anti-cheat-ready = Klar for spill med juksebeskyttelse
settings-security-anti-cheat-removing = Fjern de andre nøklene på den blå skjermen når du starter på nytt
settings-security-anti-cheat-luft-key = Epic må fortsatt legge til Lufts nøkkel i listen sin
settings-security-anti-cheat-ready-description = Spill kan kontrollere hvordan denne datamaskinen startet

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Fjern nøklene når du starter på nytt
settings-security-key-steps-remove-description = Etter omstarten spør en blå skjerm om å fjerne nøkler. Den venter bare i 10 sekunder, så trykk på en hvilken som helst tast så snart den vises.
settings-security-key-enter = Enter
settings-security-key-code = Kode { $code }
settings-security-key-steps-remove-missed = Hvis du går glipp av den, starter datamaskinen som vanlig, og du kan prøve igjen her.
settings-security-later = Senere
settings-security-restart-now = Start på nytt nå

## Security: hardware security level

settings-security-hardware = Maskinvaresikkerhet
settings-security-hardware-level-0 = Maskinvaren din har få av beskyttelsene den kunne hatt
settings-security-hardware-level-1 = Maskinvaren din har de grunnleggende beskyttelsene
settings-security-hardware-level-2 = Maskinvaren din har de viktige beskyttelsene
settings-security-hardware-level-3 = Maskinvaren din er godt beskyttet
settings-security-hardware-level-4 = Maskinvaren din beskytter seg selv mens den kjører
settings-security-hardware-level-5 = Maskinvaren din beskytter seg selv og kan bevise det
settings-security-hardware-description = { $summary }, nivå { $level } av { $highest }.
settings-security-hardware-next = For neste nivå
settings-security-hardware-highest = Dette er det høyeste nivået som finnes.
settings-security-hardware-inactive = Ikke aktiv akkurat nå
settings-security-hardware-fix-maker = { $count ->
    [one] Bare produsenten av datamaskinen kan legge til denne, vanligvis med en fastvareoppdatering:
   *[other] Bare produsenten av datamaskinen kan legge til disse, vanligvis med en fastvareoppdatering:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Denne kan slås på i fastvareinnstillingene på datamaskinen:
   *[other] Disse kan slås på i fastvareinnstillingene på datamaskinen:
}
settings-security-hardware-fix-system = { $count ->
    [one] Denne avhenger av hvordan systemet er satt opp:
   *[other] Disse avhenger av hvordan systemet er satt opp:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Denne er ikke tilgjengelig på denne datamaskinen:
   *[other] Disse er ikke tilgjengelige på denne datamaskinen:
}

## Device encryption

settings-encryption = Enhetskryptering
settings-encryption-not-encrypted = Av
settings-encryption-starts-differently = Denne datamaskinen starter annerledes nå

## Device encryption: other drives

settings-encryption-drives = Andre disker
settings-encryption-drives-hint = Krypter andre disker og minnepinner i Disker
settings-encryption-drive-encrypting = Krypterer en disk, { $percent } ferdig
settings-encryption-drive-encrypting-paused = Krypterer en disk, satt på pause ved { $percent }
settings-encryption-drive-decrypting = Dekrypterer en disk, { $percent } ferdig
settings-encryption-drive-decrypting-paused = Dekrypterer en disk, satt på pause ved { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } kryptert disk låses opp sammen med denne datamaskinen
   *[other] { $count } krypterte disker låses opp sammen med denne datamaskinen
}

## Passwords and keys (the keyring)

settings-passwords-title = Passord og nøkler
settings-passwords-not-running = Nøkkelringen kjører ikke
settings-passwords-locked = Låst
settings-passwords-contents = { $count ->
    [0] Ingenting lagret ennå
    [one] { $count } passord eller nøkkel
   *[other] { $count } passord og nøkler
}
settings-passwords-protected-chip = Beskyttet av passordet ditt og sikkerhetsbrikken
settings-passwords-protected = Beskyttet av passordet ditt
settings-passwords-unlock = Lås opp
settings-passwords-lock = Lås
settings-passwords-seal-title = Forsegle med sikkerhetsbrikken
settings-passwords-seal-description = Kopier av dem kan ikke åpnes på en annen datamaskin
settings-passwords-seal = Forsegl
settings-passwords-fingerprint-on = Låses opp med fingeravtrykket ditt
settings-passwords-fingerprint-on-description = Når du logger inn med det, låses også passordene dine opp
settings-passwords-fingerprint = Lås opp med fingeravtrykket
settings-passwords-fingerprint-description = Legg først til et fingeravtrykk i Brukere
settings-passwords-pin = Be om PIN-kode etter fingeravtrykket
settings-passwords-pin-locked = Lås opp nøkkelringen for å endre dette
settings-passwords-pin-description = Så et fingeravtrykk alene ikke kan låse dem opp
settings-passwords-lock-with-screen = Lås sammen med skjermen
settings-passwords-apps = Pålogginger og aktivitet i apper
settings-passwords-apps-locked = Lås opp nøkkelringen for å se dem
settings-passwords-apps-description = Hva apper lagrer her, og når de brukte det
settings-passwords-apps-allowed = Hvilke apper som kan bruke passordene dine
settings-passwords-apps-allowed-hint = Angis i Apper

## Passwords and keys: apps with access

settings-passwords-stores = Pålogginger i apper
settings-passwords-stores-count = { $count ->
    [one] { $count } lagret pålogging
   *[other] { $count } lagrede pålogginger
}
settings-passwords-forget = Glem
settings-passwords-forget-title = Vil du glemme det { $app } har lagret?
settings-passwords-forget-description = { $app } mister påloggingene den har lagret her, så du må kanskje logge inn i den på nytt.

## Passwords and keys: recent access

settings-passwords-history = Nylig tilgang
settings-passwords-history-read = { $app } brukte «{ $item }»
settings-passwords-history-read-unnamed = { $app } brukte et lagret passord
settings-passwords-history-saved = { $app } lagret «{ $item }»
settings-passwords-history-saved-unnamed = { $app } lagret et passord
settings-passwords-history-deleted = { $app } slettet «{ $item }»
settings-passwords-history-deleted-unnamed = { $app } slettet et lagret passord
settings-passwords-history-denied = { $app } fikk ikke bruke «{ $item }»
settings-passwords-history-denied-unnamed = { $app } fikk ikke bruke et lagret passord
settings-passwords-history-signed = { $app } signerte med «{ $item }»
settings-passwords-history-signed-unnamed = { $app } signerte med et lagret passord
settings-passwords-history-clear = Tøm historikk
settings-passwords-history-clear-button = Tøm
settings-passwords-history-clear-title = Vil du tømme nylig tilgang?
settings-passwords-history-clear-confirm = Listen over hvilke apper som har brukt nøkkelringen, og når, slettes. De lagrede passordene og nøklene dine blir som de er.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-nøkler
settings-passwords-ssh-unnamed = Navnløs nøkkel
settings-passwords-ssh-in-chip = Oppbevares i sikkerhetsbrikken
settings-passwords-ssh-added = Lagt til { $when }
settings-passwords-ssh-confirm = Spør før hver bruk
settings-passwords-ssh-confirm-label = Spør før hver bruk av { $name }
settings-passwords-ssh-add-row = Legg til en nøkkel
settings-passwords-ssh-remove-title = Vil du fjerne «{ $name }»?
settings-passwords-ssh-remove-chip = Den finnes bare i sikkerhetsbrikken på denne datamaskinen, så den forsvinner for godt. Servere som bare godtar denne nøkkelen, slipper deg ikke inn med den lenger.
settings-passwords-ssh-remove-description = Servere som bare godtar denne nøkkelen, slipper deg ikke inn med den lenger. Dette kan ikke angres.
settings-passwords-ssh-add-title = Legg til en SSH-nøkkel
settings-passwords-ssh-add-description = En ny nøkkel lages på denne datamaskinen. Kopier den offentlige nøkkelen til serverne du vil logge inn på.
settings-passwords-ssh-name = Navn
settings-passwords-ssh-name-placeholder = For eksempel jobb-PC
settings-passwords-ssh-chip = Oppbevar den i sikkerhetsbrikken
settings-passwords-ssh-chip-description = Den kan aldri kopieres fra denne datamaskinen, ikke engang av deg
settings-passwords-ssh-chip-unsupported = Sikkerhetsbrikken på denne datamaskinen kan ikke lagre SSH-nøkler
settings-passwords-ssh-add = Legg til nøkkel
