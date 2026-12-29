## Shared buttons

settings-protection-cancel = Annuller
settings-protection-close = Luk
settings-protection-restart = Genstart
settings-protection-remove = Fjern
settings-protection-turn-on = Slå til
settings-protection-set-up = Konfigurer

## Privacy: screen lock

settings-privacy-screen-lock = Skærmlås
settings-privacy-screen-off = Skærmen slukkes
settings-privacy-screen-off-never = Aldrig
settings-privacy-lock-when-off = Lås skærmen, når den slukkes
settings-privacy-lock-after = Lås efter
settings-privacy-lock-after-hint = Hvor længe der ventes, når skærmen er slukket
settings-privacy-lock-immediately = Med det samme

## Privacy: location, camera and microphone

settings-privacy-app-access = Appadgang
settings-privacy-location-services = Placeringstjenester
settings-privacy-location-services-hint = Lader apps finde ud af, hvor du er, til kort, vejr og tidszoner
settings-privacy-camera-allow = Tillad apps at bruge kameraet
settings-privacy-microphone-allow = Tillad apps at bruge mikrofonen

## Privacy: file history

settings-privacy-file-history = Filhistorik
settings-privacy-remember-files = Husk senest brugte filer
settings-privacy-keep-history = Behold historik i
settings-privacy-keep-forever = Altid
settings-privacy-clear-history = Ryd historik
settings-privacy-clear = Ryd
settings-privacy-clear-title = Vil du rydde filhistorikken?
settings-privacy-clear-description = Apps viser ikke længere de filer, du har åbnet for nylig. Selve filerne bliver, hvor de er.

## Privacy: trash and temporary files

settings-privacy-cleanup = Papirkurv og midlertidige filer
settings-privacy-empty-trash = Tøm papirkurven automatisk
settings-privacy-delete-temp = Slet midlertidige filer automatisk
settings-privacy-delete-temp-hint = Dine filer i midlertidige mapper, som intet har brugt for nylig
settings-privacy-delete-after = Slet efter

## Security: summary at the top of the page

settings-security-protections = Beskyttelser
settings-security-protected = Din enhed er beskyttet
settings-security-could-be-safer = Din enhed kunne være bedre beskyttet
settings-security-not-encrypted-description = Dens disk er ikke krypteret, så alle, der tager den ud, kan læse dine filer.
settings-security-firmware-ready-description = Firmwareopdateringer til din hardware er klar i Opdateringer.
settings-security-encrypted-secure-boot = Din disk er krypteret, og Secure Boot kontrollerer, hvordan den starter.
settings-security-encrypted = Din disk er krypteret.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Kun software, der er tillid til, kan starte denne computer
settings-security-chip = Sikkerhedschip
settings-security-chip-description = Holder nøgler sikre og kontrollerer, hvordan computeren startede
settings-firmware-updates-ready = Firmwareopdateringer er klar
settings-firmware-updates-count = { $count ->
    [one] { $count } opdatering til din hardware i Opdateringer
   *[other] { $count } opdateringer til din hardware i Opdateringer
}

## Security: signed startup

settings-security-signed-startup = Signeret opstart
settings-security-signed-startup-on = Opstartsmenuen og systemet er signeret til denne computer
settings-security-signed-startup-purpose = Lader kun software, der er signeret til denne computer, starte den
settings-security-signed-startup-restart = Tages i brug, når du genstarter
settings-security-try-again = Prøv igen

## Security: games with anti-cheat

settings-security-anti-cheat = Spil med anti-cheat
settings-security-anti-cheat-ready = Klar til spil med anti-cheat
settings-security-anti-cheat-removing = Fjern de andre nøgler på den blå skærm, når du genstarter
settings-security-anti-cheat-luft-key = Epic mangler stadig at føje Lufts nøgle til sin liste
settings-security-anti-cheat-ready-description = Spil kan kontrollere, hvordan computeren startede

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Fjern nøglerne, når du genstarter
settings-security-key-steps-remove-description = Når du har genstartet, spørger en blå skærm om at fjerne nøgler. Den venter kun 10 sekunder, så tryk på en vilkårlig tast, så snart den vises.
settings-security-key-enter = Enter
settings-security-key-code = Kode { $code }
settings-security-key-steps-remove-missed = Hvis du ikke når det, starter computeren som normalt, og du kan prøve igen her.
settings-security-later = Senere
settings-security-restart-now = Genstart nu

## Security: hardware security level

settings-security-hardware = Hardwaresikkerhed
settings-security-hardware-level-0 = Din hardware har kun få af de beskyttelser, den kunne have
settings-security-hardware-level-1 = Din hardware har den grundlæggende beskyttelse
settings-security-hardware-level-2 = Din hardware har de vigtige beskyttelser
settings-security-hardware-level-3 = Din hardware er godt beskyttet
settings-security-hardware-level-4 = Din hardware beskytter sig selv, mens den kører
settings-security-hardware-level-5 = Din hardware beskytter sig selv og kan bevise det
settings-security-hardware-description = { $summary }, niveau { $level } af { $highest }.
settings-security-hardware-next = Til næste niveau
settings-security-hardware-highest = Dette er det højeste niveau, der findes.
settings-security-hardware-inactive = Ikke aktiv lige nu
settings-security-hardware-fix-maker = { $count ->
    [one] Kun producenten af din computer kan tilføje denne, som regel med en firmwareopdatering:
   *[other] Kun producenten af din computer kan tilføje disse, som regel med en firmwareopdatering:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Denne kan slås til i din computers firmwareindstillinger:
   *[other] Disse kan slås til i din computers firmwareindstillinger:
}
settings-security-hardware-fix-system = { $count ->
    [one] Denne afhænger af, hvordan systemet er sat op:
   *[other] Disse afhænger af, hvordan systemet er sat op:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Denne findes ikke på denne computer:
   *[other] Disse findes ikke på denne computer:
}

## Device encryption

settings-encryption = Enhedskryptering
settings-encryption-not-encrypted = Slået fra
settings-encryption-starts-differently = Computeren starter anderledes nu

## Device encryption: other drives

settings-encryption-drives = Andre drev
settings-encryption-drives-hint = Krypter andre drev og USB-stik i Diske
settings-encryption-drive-encrypting = Krypterer et drev, { $percent } færdig
settings-encryption-drive-encrypting-paused = Krypterer et drev, sat på pause ved { $percent }
settings-encryption-drive-decrypting = Dekrypterer et drev, { $percent } færdig
settings-encryption-drive-decrypting-paused = Dekrypterer et drev, sat på pause ved { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } krypteret drev låses op sammen med denne computer
   *[other] { $count } krypterede drev låses op sammen med denne computer
}

## Passwords and keys (the keyring)

settings-passwords-title = Adgangskoder og nøgler
settings-passwords-not-running = Din nøglering kører ikke
settings-passwords-locked = Låst
settings-passwords-contents = { $count ->
    [0] Intet gemt endnu
    [one] { $count } adgangskode eller nøgle
   *[other] { $count } adgangskoder og nøgler
}
settings-passwords-protected-chip = Beskyttet af din adgangskode og sikkerhedschippen
settings-passwords-protected = Beskyttet af din adgangskode
settings-passwords-unlock = Lås op
settings-passwords-lock = Lås
settings-passwords-seal-title = Forsegl med sikkerhedschippen
settings-passwords-seal-description = Kopier af dem kan ikke åbnes på en anden computer
settings-passwords-seal = Forsegl
settings-passwords-fingerprint-on = Låses op med dit fingeraftryk
settings-passwords-fingerprint-on-description = Når du logger ind med det, låses dine adgangskoder også op
settings-passwords-fingerprint = Lås op med dit fingeraftryk
settings-passwords-fingerprint-description = Tilføj først et fingeraftryk i Brugere
settings-passwords-pin = Bed om en pinkode efter fingeraftrykket
settings-passwords-pin-locked = Lås din nøglering op for at ændre dette
settings-passwords-pin-description = Så et fingeraftryk alene ikke kan låse dem op
settings-passwords-lock-with-screen = Lås sammen med skærmen
settings-passwords-apps = Applogins og aktivitet
settings-passwords-apps-locked = Lås din nøglering op for at se dem
settings-passwords-apps-description = Hvad apps gemmer her, og hvornår de brugte det
settings-passwords-apps-allowed = Hvilke apps der må bruge dine adgangskoder
settings-passwords-apps-allowed-hint = Indstilles i Apps

## Passwords and keys: apps with access

settings-passwords-stores = Applogins
settings-passwords-stores-count = { $count ->
    [one] { $count } gemt login
   *[other] { $count } gemte logins
}
settings-passwords-forget = Glem
settings-passwords-forget-title = Vil du glemme det, { $app } har gemt?
settings-passwords-forget-description = { $app } mister de logins, der var gemt her, så du skal måske logge ind igen.

## Passwords and keys: recent access

settings-passwords-history = Seneste adgang
settings-passwords-history-read = { $app } brugte »{ $item }«
settings-passwords-history-read-unnamed = { $app } brugte en gemt adgangskode
settings-passwords-history-saved = { $app } gemte »{ $item }«
settings-passwords-history-saved-unnamed = { $app } gemte en adgangskode
settings-passwords-history-deleted = { $app } slettede »{ $item }«
settings-passwords-history-deleted-unnamed = { $app } slettede en gemt adgangskode
settings-passwords-history-denied = { $app } fik ikke lov til at bruge »{ $item }«
settings-passwords-history-denied-unnamed = { $app } fik ikke lov til at bruge en gemt adgangskode
settings-passwords-history-signed = { $app } signerede med »{ $item }«
settings-passwords-history-signed-unnamed = { $app } signerede med en gemt adgangskode
settings-passwords-history-clear = Ryd historik
settings-passwords-history-clear-button = Ryd
settings-passwords-history-clear-title = Vil du rydde seneste adgang?
settings-passwords-history-clear-confirm = Listen over, hvilke apps der har brugt din nøglering, og hvornår, slettes. Dine gemte adgangskoder og nøgler forbliver, som de er.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-nøgler
settings-passwords-ssh-unnamed = Unavngivet nøgle
settings-passwords-ssh-in-chip = Opbevares i sikkerhedschippen
settings-passwords-ssh-added = Tilføjet { $when }
settings-passwords-ssh-confirm = Spørg før hver brug
settings-passwords-ssh-confirm-label = Spørg før hver brug af { $name }
settings-passwords-ssh-add-row = Tilføj en nøgle
settings-passwords-ssh-remove-title = Vil du fjerne »{ $name }«?
settings-passwords-ssh-remove-chip = Den findes kun i denne computers sikkerhedschip, så den forsvinder for altid. Servere, der kun accepterer denne nøgle, lukker dig ikke længere ind med den.
settings-passwords-ssh-remove-description = Servere, der kun accepterer denne nøgle, lukker dig ikke længere ind med den. Det kan ikke fortrydes.
settings-passwords-ssh-add-title = Tilføj en SSH-nøgle
settings-passwords-ssh-add-description = Der oprettes en ny nøgle på denne computer. Kopier dens offentlige nøgle til de servere, du vil logge ind på.
settings-passwords-ssh-name = Navn
settings-passwords-ssh-name-placeholder = For eksempel arbejdscomputer
settings-passwords-ssh-chip = Opbevar den i sikkerhedschippen
settings-passwords-ssh-chip-description = Den kan aldrig kopieres fra denne computer, heller ikke af dig
settings-passwords-ssh-chip-unsupported = Denne computers sikkerhedschip kan ikke rumme SSH-nøgler
settings-passwords-ssh-add = Tilføj nøgle
