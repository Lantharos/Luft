## Shared buttons

settings-protection-cancel = Avbryt
settings-protection-close = Lukk
settings-protection-restart = Start på nytt
settings-protection-remove = Fjern
settings-protection-turn-on = Slå på
settings-protection-set-up = Set opp

## Privacy: screen lock

settings-privacy-screen-lock = Skjermlås
settings-privacy-screen-off = Skjermen blir slått av
settings-privacy-screen-off-never = Aldri
settings-privacy-lock-when-off = Lås skjermen når han blir slått av
settings-privacy-lock-after = Lås etter
settings-privacy-lock-after-hint = Kor lenge det skal ventast etter at skjermen er av
settings-privacy-lock-immediately = Med ein gong

## Privacy: location, camera and microphone

settings-privacy-app-access = Apptilgang
settings-privacy-location-services = Posisjonstenester
settings-privacy-location-services-hint = Lèt appar finne ut kvar du er, for kart, vêr og tidssoner
settings-privacy-camera-allow = Tillat appar å bruke kameraet
settings-privacy-microphone-allow = Tillat appar å bruke mikrofonen

## Privacy: file history

settings-privacy-file-history = Filhistorikk
settings-privacy-remember-files = Hugs nyleg brukte filer
settings-privacy-keep-history = Behald historikken i
settings-privacy-keep-forever = For alltid
settings-privacy-clear-history = Tøm historikken
settings-privacy-clear = Tøm
settings-privacy-clear-title = Tømme filhistorikken?
settings-privacy-clear-description = Appar viser ikkje lenger filene du har opna nyleg. Sjølve filene blir verande der dei er.

## Privacy: trash and temporary files

settings-privacy-cleanup = Papirkorg og mellombelse filer
settings-privacy-empty-trash = Tøm papirkorga automatisk
settings-privacy-delete-temp = Slett mellombelse filer automatisk
settings-privacy-delete-temp-hint = Filene dine i mellombelse mapper som ingenting har brukt i det siste
settings-privacy-delete-after = Slett etter

## Security: summary at the top of the page

settings-security-protections = Vern
settings-security-protected = Eininga di er verna
settings-security-could-be-safer = Eininga di kunne vore tryggare
settings-security-not-encrypted-description = Disken er ikkje kryptert, så alle som tek han ut, kan lese filene dine.
settings-security-firmware-ready-description = Fastvareoppdateringar for maskinvara di er klare under Oppdateringar.
settings-security-encrypted-secure-boot = Disken din er kryptert, og Secure Boot kontrollerer korleis datamaskinen startar.
settings-security-encrypted = Disken din er kryptert.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Berre klarert programvare kan starte denne datamaskinen
settings-security-chip = Tryggleiksbrikke
settings-security-chip-description = Held nøklar trygge og kontrollerer korleis denne datamaskinen starta
settings-firmware-updates-ready = Fastvareoppdateringar er klare
settings-firmware-updates-count = { $count ->
    [one] { $count } oppdatering for maskinvara di under Oppdateringar
   *[other] { $count } oppdateringar for maskinvara di under Oppdateringar
}

## Security: signed startup

settings-security-signed-startup = Signert oppstart
settings-security-signed-startup-on = Oppstartsmenyen og systemet er signerte for denne datamaskinen
settings-security-signed-startup-purpose = Lèt berre programvare som er signert for denne datamaskinen, starte han
settings-security-signed-startup-restart = Blir teken i bruk når du har starta på nytt
settings-security-try-again = Prøv igjen

## Security: games with anti-cheat

settings-security-anti-cheat = Spel med anti-juks
settings-security-anti-cheat-ready = Klar for spel med anti-juks
settings-security-anti-cheat-removing = Fjern dei andre nøklane på den blå skjermen når du startar på nytt
settings-security-anti-cheat-luft-key = Epic må framleis leggje nøkkelen til Luft inn på lista si
settings-security-anti-cheat-ready-description = Spel kan kontrollere korleis denne datamaskinen starta

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Fjern nøklane når du startar på nytt
settings-security-key-steps-remove-description = Når du har starta på nytt, spør ein blå skjerm om å fjerne nøklar. Han ventar berre i 10 sekund, så trykk på ein tast med ein gong han dukkar opp.
settings-security-key-enter = Enter
settings-security-key-code = Kode { $code }
settings-security-key-steps-remove-missed = Om du ikkje rekk det, startar datamaskinen som vanleg, og du kan prøve igjen her.
settings-security-later = Seinare
settings-security-restart-now = Start på nytt no

## Security: hardware security level

settings-security-hardware = Maskinvaretryggleik
settings-security-hardware-level-0 = Maskinvara di har få av verna ho kunne hatt
settings-security-hardware-level-1 = Maskinvara di har dei grunnleggjande verna
settings-security-hardware-level-2 = Maskinvara di har dei viktige verna
settings-security-hardware-level-3 = Maskinvara di er godt verna
settings-security-hardware-level-4 = Maskinvara di vernar seg sjølv medan ho køyrer
settings-security-hardware-level-5 = Maskinvara di vernar seg sjølv og kan prove det
settings-security-hardware-description = { $summary }, nivå { $level } av { $highest }.
settings-security-hardware-next = For neste nivå
settings-security-hardware-highest = Dette er det høgste nivået som finst.
settings-security-hardware-inactive = Ikkje aktive no
settings-security-hardware-fix-maker = { $count ->
    [one] Berre produsenten av datamaskinen kan leggje til dette, vanlegvis med ei fastvareoppdatering:
   *[other] Berre produsenten av datamaskinen kan leggje til desse, vanlegvis med ei fastvareoppdatering:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Dette kan slåast på i fastvareinnstillingane til datamaskinen:
   *[other] Desse kan slåast på i fastvareinnstillingane til datamaskinen:
}
settings-security-hardware-fix-system = { $count ->
    [one] Dette kjem an på korleis systemet er sett opp:
   *[other] Desse kjem an på korleis systemet er sett opp:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Dette er ikkje tilgjengeleg på denne datamaskinen:
   *[other] Desse er ikkje tilgjengelege på denne datamaskinen:
}

## Device encryption

settings-encryption = Einingskryptering
settings-encryption-not-encrypted = Av
settings-encryption-starts-differently = Denne datamaskinen startar annleis no

## Device encryption: other drives

settings-encryption-drives = Andre stasjonar
settings-encryption-drives-hint = Krypter andre stasjonar og minnepinnar i Diskar
settings-encryption-drive-encrypting = Krypterer ein stasjon, { $percent } ferdig
settings-encryption-drive-encrypting-paused = Krypterer ein stasjon, sett på pause ved { $percent }
settings-encryption-drive-decrypting = Dekrypterer ein stasjon, { $percent } ferdig
settings-encryption-drive-decrypting-paused = Dekrypterer ein stasjon, sett på pause ved { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } kryptert stasjon blir låst opp saman med denne datamaskinen
   *[other] { $count } krypterte stasjonar blir låste opp saman med denne datamaskinen
}

## Passwords and keys (the keyring)

settings-passwords-title = Passord og nøklar
settings-passwords-not-running = Nøkkelringen køyrer ikkje
settings-passwords-locked = Låst
settings-passwords-contents = { $count ->
    [0] Ingenting lagra enno
    [one] { $count } passord eller nøkkel
   *[other] { $count } passord og nøklar
}
settings-passwords-protected-chip = Verna av passordet ditt og tryggleiksbrikka
settings-passwords-protected = Verna av passordet ditt
settings-passwords-unlock = Lås opp
settings-passwords-lock = Lås
settings-passwords-seal-title = Forsegl med tryggleiksbrikka
settings-passwords-seal-description = Kopiar av dei kan ikkje opnast på ein annan datamaskin
settings-passwords-seal = Forsegl
settings-passwords-fingerprint-on = Blir låst opp med fingeravtrykket ditt
settings-passwords-fingerprint-on-description = Når du loggar inn med det, blir passorda dine òg låste opp
settings-passwords-fingerprint = Lås opp med fingeravtrykket ditt
settings-passwords-fingerprint-description = Legg først til eit fingeravtrykk under Brukarar
settings-passwords-pin = Spør etter PIN-kode etter fingeravtrykket
settings-passwords-pin-locked = Lås opp nøkkelringen for å endre dette
settings-passwords-pin-description = Så eit fingeravtrykk åleine ikkje kan låse dei opp
settings-passwords-lock-with-screen = Lås saman med skjermen
settings-passwords-apps = Innloggingar og aktivitet i appar
settings-passwords-apps-locked = Lås opp nøkkelringen for å sjå dei
settings-passwords-apps-description = Kva appar lagrar her, og når dei brukte det
settings-passwords-apps-allowed = Kva appar som kan bruke passorda dine
settings-passwords-apps-allowed-hint = Blir stilt inn under Appar

## Passwords and keys: apps with access

settings-passwords-stores = Innloggingar i appar
settings-passwords-stores-count = { $count ->
    [one] { $count } lagra innlogging
   *[other] { $count } lagra innloggingar
}
settings-passwords-forget = Gløym
settings-passwords-forget-title = Gløyme det { $app } har lagra?
settings-passwords-forget-description = { $app } mistar innloggingane som er lagra her, så du må kanskje logge inn att.

## Passwords and keys: recent access

settings-passwords-history = Nyleg tilgang
settings-passwords-history-read = { $app } brukte «{ $item }»
settings-passwords-history-read-unnamed = { $app } brukte eit lagra passord
settings-passwords-history-saved = { $app } lagra «{ $item }»
settings-passwords-history-saved-unnamed = { $app } lagra eit passord
settings-passwords-history-deleted = { $app } sletta «{ $item }»
settings-passwords-history-deleted-unnamed = { $app } sletta eit lagra passord
settings-passwords-history-denied = { $app } fekk ikkje bruke «{ $item }»
settings-passwords-history-denied-unnamed = { $app } fekk ikkje bruke eit lagra passord
settings-passwords-history-signed = { $app } signerte med «{ $item }»
settings-passwords-history-signed-unnamed = { $app } signerte med eit lagra passord
settings-passwords-history-clear = Tøm historikken
settings-passwords-history-clear-button = Tøm
settings-passwords-history-clear-title = Tømme nyleg tilgang?
settings-passwords-history-clear-confirm = Lista over kva appar som har brukt nøkkelringen, og når, blir sletta. Dei lagra passorda og nøklane dine blir verande som dei er.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-nøklar
settings-passwords-ssh-unnamed = Nøkkel utan namn
settings-passwords-ssh-in-chip = Lagra i tryggleiksbrikka
settings-passwords-ssh-added = Lagd til { $when }
settings-passwords-ssh-confirm = Spør før kvar bruk
settings-passwords-ssh-confirm-label = Spør før kvar bruk av { $name }
settings-passwords-ssh-add-row = Legg til ein nøkkel
settings-passwords-ssh-remove-title = Fjerne «{ $name }»?
settings-passwords-ssh-remove-chip = Han finst berre i tryggleiksbrikka på denne datamaskinen, så han blir borte for godt. Tenarar som berre godtek denne nøkkelen, slepp deg ikkje inn med han lenger.
settings-passwords-ssh-remove-description = Tenarar som berre godtek denne nøkkelen, slepp deg ikkje inn med han lenger. Dette kan ikkje angrast.
settings-passwords-ssh-add-title = Legg til ein SSH-nøkkel
settings-passwords-ssh-add-description = Ein ny nøkkel blir laga på denne datamaskinen. Kopier den offentlege nøkkelen hans til tenarane du vil logge inn på.
settings-passwords-ssh-name = Namn
settings-passwords-ssh-name-placeholder = Til dømes jobb-PC
settings-passwords-ssh-chip = Lagre han i tryggleiksbrikka
settings-passwords-ssh-chip-description = Han kan aldri kopierast ut av denne datamaskinen, ikkje eingong av deg
settings-passwords-ssh-chip-unsupported = Tryggleiksbrikka på denne datamaskinen kan ikkje lagre SSH-nøklar
settings-passwords-ssh-add = Legg til nøkkel
