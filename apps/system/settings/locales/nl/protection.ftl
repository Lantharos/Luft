## Shared buttons

settings-protection-cancel = Annuleren
settings-protection-close = Sluiten
settings-protection-restart = Opnieuw opstarten
settings-protection-remove = Verwijderen
settings-protection-turn-on = Inschakelen
settings-protection-set-up = Instellen

## Privacy: screen lock

settings-privacy-screen-lock = Schermvergrendeling
settings-privacy-screen-off = Scherm gaat uit
settings-privacy-screen-off-never = Nooit
settings-privacy-lock-when-off = Scherm vergrendelen als het uitgaat
settings-privacy-lock-after = Vergrendelen na
settings-privacy-lock-after-hint = Hoelang er gewacht wordt nadat het scherm uit is gegaan
settings-privacy-lock-immediately = Meteen

## Privacy: location, camera and microphone

settings-privacy-app-access = Toegang voor apps
settings-privacy-location-services = Locatievoorzieningen
settings-privacy-location-services-hint = Laat apps zien waar je bent, voor kaarten, weer en tijdzones
settings-privacy-camera-allow = Apps toegang geven tot de camera
settings-privacy-microphone-allow = Apps toegang geven tot de microfoon

## Privacy: file history

settings-privacy-file-history = Bestandsgeschiedenis
settings-privacy-remember-files = Onlangs gebruikte bestanden onthouden
settings-privacy-keep-history = Geschiedenis bewaren
settings-privacy-keep-forever = Altijd
settings-privacy-clear-history = Geschiedenis wissen
settings-privacy-clear = Wissen
settings-privacy-clear-title = Bestandsgeschiedenis wissen?
settings-privacy-clear-description = Apps tonen de bestanden die je onlangs hebt geopend niet meer. De bestanden zelf blijven waar ze zijn.

## Privacy: trash and temporary files

settings-privacy-cleanup = Prullenbak en tijdelijke bestanden
settings-privacy-empty-trash = Prullenbak automatisch legen
settings-privacy-delete-temp = Tijdelijke bestanden automatisch verwijderen
settings-privacy-delete-temp-hint = Je bestanden in tijdelijke mappen die al een tijd niet zijn gebruikt
settings-privacy-delete-after = Verwijderen na

## Security: summary at the top of the page

settings-security-protections = Beveiligingen
settings-security-protected = Je apparaat is beveiligd
settings-security-could-be-safer = Je apparaat kan veiliger
settings-security-not-encrypted-description = De schijf is niet versleuteld, dus iedereen die hem eruit haalt, kan je bestanden lezen.
settings-security-firmware-ready-description = Firmware-updates voor je hardware staan klaar in Updates.
settings-security-encrypted-secure-boot = Je schijf is versleuteld en Secure Boot controleert hoe de computer opstart.
settings-security-encrypted = Je schijf is versleuteld.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Alleen vertrouwde software kan deze computer opstarten
settings-security-chip = Beveiligingschip
settings-security-chip-description = Bewaart sleutels veilig en controleert hoe deze computer is opgestart
settings-firmware-updates-ready = Firmware-updates staan klaar
settings-firmware-updates-count = { $count ->
    [one] { $count } update voor je hardware in Updates
   *[other] { $count } updates voor je hardware in Updates
}

## Security: signed startup

settings-security-signed-startup = Ondertekend opstarten
settings-security-signed-startup-on = Het opstartmenu en het systeem zijn ondertekend voor deze computer
settings-security-signed-startup-purpose = Laat alleen software opstarten die voor deze computer is ondertekend
settings-security-signed-startup-restart = Wordt gebruikt nadat je opnieuw hebt opgestart
settings-security-try-again = Opnieuw proberen

## Security: games with anti-cheat

settings-security-anti-cheat = Games met anti-cheat
settings-security-anti-cheat-ready = Klaar voor games met anti-cheat
settings-security-anti-cheat-removing = Verwijder de andere sleutels op het blauwe scherm als je opnieuw opstart
settings-security-anti-cheat-luft-key = Epic moet de sleutel van Luft nog aan zijn lijst toevoegen
settings-security-anti-cheat-ready-description = Games kunnen controleren hoe deze computer is opgestart

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Verwijder de sleutels als je opnieuw opstart
settings-security-key-steps-remove-description = Na het opnieuw opstarten vraagt een blauw scherm of je sleutels wilt verwijderen. Het wacht maar 10 seconden, dus druk op een toets zodra het verschijnt.
settings-security-key-enter = Enter
settings-security-key-code = Code { $code }
settings-security-key-steps-remove-missed = Als je het mist, start je computer gewoon op en kun je het hier opnieuw proberen.
settings-security-later = Later
settings-security-restart-now = Nu opnieuw opstarten

## Security: hardware security level

settings-security-hardware = Hardwarebeveiliging
settings-security-hardware-level-0 = Je hardware heeft weinig van de beveiligingen die mogelijk zijn
settings-security-hardware-level-1 = Je hardware heeft de basisbeveiligingen
settings-security-hardware-level-2 = Je hardware heeft de belangrijke beveiligingen
settings-security-hardware-level-3 = Je hardware is goed beveiligd
settings-security-hardware-level-4 = Je hardware bewaakt zichzelf terwijl hij draait
settings-security-hardware-level-5 = Je hardware bewaakt zichzelf en kan dat aantonen
settings-security-hardware-description = { $summary }, niveau { $level } van { $highest }.
settings-security-hardware-next = Voor het volgende niveau
settings-security-hardware-highest = Dit is het hoogste niveau dat er is.
settings-security-hardware-inactive = Op dit moment niet actief
settings-security-hardware-fix-maker = { $count ->
    [one] Alleen de fabrikant van je computer kan dit toevoegen, meestal met een firmware-update:
   *[other] Alleen de fabrikant van je computer kan deze toevoegen, meestal met een firmware-update:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Dit kan worden ingeschakeld in de firmware-instellingen van je computer:
   *[other] Deze kunnen worden ingeschakeld in de firmware-instellingen van je computer:
}
settings-security-hardware-fix-system = { $count ->
    [one] Dit hangt af van hoe het systeem is ingesteld:
   *[other] Deze hangen af van hoe het systeem is ingesteld:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Dit is niet beschikbaar op deze computer:
   *[other] Deze zijn niet beschikbaar op deze computer:
}

## Device encryption

settings-encryption = Apparaatversleuteling
settings-encryption-not-encrypted = Uit
settings-encryption-starts-differently = Deze computer start nu anders op

## Device encryption: other drives

settings-encryption-drives = Andere schijven
settings-encryption-drives-hint = Versleutel andere schijven en usb-sticks in Schijven
settings-encryption-drive-encrypting = Schijf wordt versleuteld, { $percent } klaar
settings-encryption-drive-encrypting-paused = Schijf wordt versleuteld, gepauzeerd bij { $percent }
settings-encryption-drive-decrypting = Schijf wordt ontsleuteld, { $percent } klaar
settings-encryption-drive-decrypting-paused = Schijf wordt ontsleuteld, gepauzeerd bij { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } versleutelde schijf ontgrendelt met deze computer
   *[other] { $count } versleutelde schijven ontgrendelen met deze computer
}

## Passwords and keys (the keyring)

settings-passwords-title = Wachtwoorden en sleutels
settings-passwords-not-running = Je sleutelbos is niet actief
settings-passwords-locked = Vergrendeld
settings-passwords-contents = { $count ->
    [0] Nog niets bewaard
    [one] { $count } wachtwoord of sleutel
   *[other] { $count } wachtwoorden en sleutels
}
settings-passwords-protected-chip = Beveiligd met je wachtwoord en de beveiligingschip
settings-passwords-protected = Beveiligd met je wachtwoord
settings-passwords-unlock = Ontgrendelen
settings-passwords-lock = Vergrendelen
settings-passwords-seal-title = Verzegelen met de beveiligingschip
settings-passwords-seal-description = Kopieën ervan kunnen niet op een andere computer worden geopend
settings-passwords-seal = Verzegelen
settings-passwords-fingerprint-on = Ontgrendelt met je vingerafdruk
settings-passwords-fingerprint-on-description = Als je je ermee aanmeldt, worden ook je wachtwoorden ontgrendeld
settings-passwords-fingerprint = Ontgrendelen met je vingerafdruk
settings-passwords-fingerprint-description = Voeg eerst een vingerafdruk toe bij Gebruikers
settings-passwords-pin = Na de vingerafdruk om een pincode vragen
settings-passwords-pin-locked = Ontgrendel je sleutelbos om dit te wijzigen
settings-passwords-pin-description = Zodat een vingerafdruk alleen ze niet kan ontgrendelen
settings-passwords-lock-with-screen = Vergrendelen met het scherm
settings-passwords-apps = Aanmeldgegevens en activiteit van apps
settings-passwords-apps-locked = Ontgrendel je sleutelbos om ze te zien
settings-passwords-apps-description = Wat apps hier bewaren en wanneer ze het gebruikten
settings-passwords-apps-allowed = Welke apps je wachtwoorden mogen gebruiken
settings-passwords-apps-allowed-hint = In te stellen bij Apps

## Passwords and keys: apps with access

settings-passwords-stores = Aanmeldgegevens van apps
settings-passwords-stores-count = { $count ->
    [one] { $count } bewaarde aanmelding
   *[other] { $count } bewaarde aanmeldingen
}
settings-passwords-forget = Vergeten
settings-passwords-forget-title = Vergeten wat { $app } heeft bewaard?
settings-passwords-forget-description = { $app } verliest de aanmeldgegevens die het hier bewaarde, dus misschien moet je je opnieuw aanmelden.

## Passwords and keys: recent access

settings-passwords-history = Recente toegang
settings-passwords-history-read = { $app } heeft “{ $item }” gebruikt
settings-passwords-history-read-unnamed = { $app } heeft een bewaard wachtwoord gebruikt
settings-passwords-history-saved = { $app } heeft “{ $item }” bewaard
settings-passwords-history-saved-unnamed = { $app } heeft een wachtwoord bewaard
settings-passwords-history-deleted = { $app } heeft “{ $item }” verwijderd
settings-passwords-history-deleted-unnamed = { $app } heeft een bewaard wachtwoord verwijderd
settings-passwords-history-denied = { $app } mocht “{ $item }” niet gebruiken
settings-passwords-history-denied-unnamed = { $app } mocht een bewaard wachtwoord niet gebruiken
settings-passwords-history-signed = { $app } heeft ondertekend met “{ $item }”
settings-passwords-history-signed-unnamed = { $app } heeft ondertekend met een bewaard wachtwoord
settings-passwords-history-clear = Geschiedenis wissen
settings-passwords-history-clear-button = Wissen
settings-passwords-history-clear-title = Recente toegang wissen?
settings-passwords-history-clear-confirm = De lijst met welke apps je sleutelbos hebben gebruikt en wanneer, wordt gewist. Je bewaarde wachtwoorden en sleutels blijven zoals ze zijn.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-sleutels
settings-passwords-ssh-unnamed = Naamloze sleutel
settings-passwords-ssh-in-chip = Bewaard in de beveiligingschip
settings-passwords-ssh-added = Toegevoegd: { $when }
settings-passwords-ssh-confirm = Vóór elk gebruik vragen
settings-passwords-ssh-confirm-label = Vóór elk gebruik van { $name } vragen
settings-passwords-ssh-add-row = Sleutel toevoegen
settings-passwords-ssh-remove-title = “{ $name }” verwijderen?
settings-passwords-ssh-remove-chip = Deze sleutel bestaat alleen in de beveiligingschip van deze computer en is dus voorgoed weg. Servers die alleen deze sleutel accepteren, laten je er niet meer mee binnen.
settings-passwords-ssh-remove-description = Servers die alleen deze sleutel accepteren, laten je er niet meer mee binnen. Dit kan niet ongedaan worden gemaakt.
settings-passwords-ssh-add-title = SSH-sleutel toevoegen
settings-passwords-ssh-add-description = Er wordt een nieuwe sleutel gemaakt op deze computer. Kopieer de openbare sleutel naar de servers waarbij je je wilt aanmelden.
settings-passwords-ssh-name = Naam
settings-passwords-ssh-name-placeholder = Bijvoorbeeld werklaptop
settings-passwords-ssh-chip = Bewaren in de beveiligingschip
settings-passwords-ssh-chip-description = De sleutel kan nooit van deze computer worden gekopieerd, zelfs niet door jou
settings-passwords-ssh-chip-unsupported = De beveiligingschip van deze computer kan geen SSH-sleutels bewaren
settings-passwords-ssh-add = Sleutel toevoegen
