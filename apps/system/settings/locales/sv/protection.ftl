## Shared buttons

settings-protection-cancel = Avbryt
settings-protection-continue = Fortsätt
settings-protection-close = Stäng
settings-protection-restart = Starta om
settings-protection-remove = Ta bort
settings-protection-turn-on = Slå på
settings-protection-set-up = Konfigurera

## Privacy: screen lock

settings-privacy-screen-lock = Skärmlås
settings-privacy-screen-off = Skärmen släcks
settings-privacy-screen-off-never = Aldrig
settings-privacy-lock-when-off = Lås skärmen när den släcks
settings-privacy-lock-after = Lås efter
settings-privacy-lock-after-hint = När skärmen har släckts
settings-privacy-lock-immediately = Direkt

## Privacy: location, camera and microphone

settings-privacy-app-access = Appåtkomst
settings-privacy-location-services = Platstjänster
settings-privacy-location-services-hint = För kartor, väder och tidszoner
settings-privacy-camera-allow = Tillåt att appar använder kameran
settings-privacy-microphone-allow = Tillåt att appar använder mikrofonen
settings-privacy-online = Online
settings-privacy-lookups = Väder och valutakurser
settings-privacy-lookups-hint = Via luft.computer, som bara får veta ungefär var du är
settings-crash-reports = Kraschrapporter
settings-crash-reports-description = När ett av Lufts egna program stängs oväntat kan en rapport hjälpa till att åtgärda felet.
settings-crash-reports-unavailable = Den här versionen av Luft skickar inga kraschrapporter.
settings-crash-reports-send = Skicka rapporter
settings-crash-reports-ask = Fråga varje gång
settings-crash-reports-always = Skicka utan att fråga
settings-crash-reports-never = Skicka aldrig
settings-crash-reports-contents = Vad en rapport innehåller
settings-crash-reports-holds-program = Vilket program som stängdes och vilken version av Luft du har
settings-crash-reports-holds-failure = Hur det stängdes, till exempel vilket fel som uppstod
settings-crash-reports-holds-stack = Var i programmets kod felet inträffade
settings-crash-reports-holds-system = Vem som tillverkat grafikkortet och om det använder NVIDIAs drivrutin
settings-crash-reports-holds-install = Ett slumpmässigt nummer för datorn, så att samma problem räknas en gång per dator
settings-crash-reports-never-holds = Rapporten innehåller aldrig dina filer, det som visades på skärmen, programmets minne, ditt namn, datorns namn eller något annat som identifierar dig. Sökvägar i din hemkatalog tas bort.
settings-crash-reports-close = Stäng
settings-crash-reports-install = Slumpmässigt nummer för datorn
settings-crash-reports-install-hint = Skapas när den första rapporten skickas
settings-crash-reports-reset = Återställ
settings-crash-reports-reset-title = Återställa det slumpmässiga numret?
settings-crash-reports-reset-description = Nästa rapport som skickas får ett nytt nummer och kan därför inte kopplas till tidigare rapporter.

## Privacy: file history

settings-privacy-file-history = Filhistorik
settings-privacy-remember-files = Kom ihåg senast använda filer
settings-privacy-keep-history = Spara historik i
settings-privacy-keep-forever = För alltid
settings-privacy-clear-history = Rensa historik
settings-privacy-clear = Rensa
settings-privacy-clear-title = Vill du rensa filhistoriken?
settings-privacy-clear-description = Filerna ligger kvar där de är.

## Privacy: trash and temporary files

settings-privacy-cleanup = Papperskorg och tillfälliga filer
settings-privacy-empty-trash = Töm papperskorgen automatiskt
settings-privacy-delete-temp = Radera tillfälliga filer automatiskt
settings-privacy-delete-temp-hint = Dina filer i tillfälliga mappar som inte har använts på sistone
settings-privacy-delete-screenshots = Radera skärmbilder automatiskt
settings-privacy-delete-screenshots-hint = De hamnar först i papperskorgen
settings-privacy-delete-after = Radera efter

## Security: summary at the top of the page

settings-security-protections = Skydd
settings-security-protected = Din enhet är skyddad
settings-security-could-be-safer = Din enhet kan bli säkrare
settings-security-not-encrypted-description = Disken är okrypterad. Den som tar ut den kan läsa dina filer.
settings-security-starts-differently-description = Om du har ändrat inställningarna för Secure Boot kan du bekräfta det så att disken låses upp automatiskt igen.
settings-security-needed-recovery-key = Disken behövde återställningsnyckeln
settings-security-needed-recovery-key-description = Koppla säkerhetschippet igen så att disken låses upp av sig själv.
settings-security-firmware-ready-description = Firmwareuppdateringar för din maskinvara finns i Uppdateringar.
settings-security-encrypted-secure-boot = Disken är krypterad och Secure Boot kontrollerar hur den startar.
settings-security-encrypted = Din disk är krypterad.
settings-security-secure-boot-unfinished = Secure Boot är ännu inte konfigurerat för Luft

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Bara betrodd programvara kan starta den här datorn
settings-security-chip = Säkerhetschip
settings-security-chip-description = Förvarar nycklar säkert och kontrollerar hur datorn startade
settings-firmware-updates-ready = Firmwareuppdateringar finns
settings-firmware-updates-count = { $count ->
    [one] { $count } uppdatering för din maskinvara i Uppdateringar
   *[other] { $count } uppdateringar för din maskinvara i Uppdateringar
}

## Security: signed startup

settings-security-signed-startup = Signerad start
settings-security-signed-startup-on = Startmenyn och systemet är signerade för den här datorn
settings-security-signed-startup-purpose = Låter bara programvara som är signerad för den här datorn starta den
settings-security-signed-startup-restart = Börjar användas efter att du startar om
settings-security-signed-startup-next = Luft har en ny nyckel för Secure Boot som behöver läggas till på datorn
settings-security-signed-startup-finish = Slutför konfigurationen av Secure Boot på den blå skärmen när du startar om
settings-security-signed-startup-retry = Du missade den blå skärmen. Den visas igen när du startar om.
settings-security-signed-startup-gave-up = Secure Boot blev inte konfigurerat efter några omstarter
settings-security-try-again = Försök igen

## Security: games with anti-cheat

settings-security-anti-cheat = Spel med fuskskydd
settings-security-anti-cheat-ready = Redo för spel med fuskskydd
settings-security-anti-cheat-removing = Ta bort de andra nycklarna på den blå skärmen när du startar om
settings-security-anti-cheat-luft-key = Epic behöver fortfarande lägga till Lufts nyckel i sin lista
settings-security-anti-cheat-ready-description = Spel kan kontrollera hur datorn startade
settings-secure-boot-not-set-up = Ännu inte konfigurerat för Luft
settings-secure-boot-off = Secure Boot är avstängt
settings-secure-boot-off-description = Du kan aktivera funktionen i datorns inställningar för fast programvara
settings-secure-boot-ready = Konfigurerat för Luft
settings-secure-boot-pending-title = Slutför konfigurationen av Secure Boot
settings-secure-boot-pending-description = Starta om och följ sedan stegen nedan på den blå skärmen som visas
settings-secure-boot-missed-description = Du missade den blå skärmen förra gången. Starta om och försök igen med samma kod.
settings-secure-boot-none-title = Konfigurera Secure Boot för Luft
settings-secure-boot-next-title = Lägg till Lufts nya nyckel för Secure Boot
settings-secure-boot-none-description = Det krävs en omstart och en kod som du skriver på en blå skärm
settings-secure-boot-gave-up-description = Konfigurationen slutfördes inte efter några omstarter. Försök igen när du är redo
settings-secure-boot-without-key = Tills det är konfigurerat startar Luft utan sin startmeny, och disken kan begära sin återställningsnyckel efter uppdateringar.
settings-secure-boot-without-key-unencrypted = Tills det är konfigurerat startar Luft utan sin startmeny.
settings-secure-boot-steps = På den blå skärmen
settings-secure-boot-steps-description = Den blå skärmen är alltid på engelska. Använd piltangenterna och Enter där.
settings-secure-boot-code-hidden = Du behöver koden på den blå skärmen.
settings-secure-boot-show-code = Visa kod
settings-secure-boot-code-hint = Skriv alla åtta siffror utan mellanslag.
settings-secure-boot-missed-note = Om du missar den startar Luft ändå, men disken kan be om sin återställningsnyckel en gång. Koden är densamma, så du kan försöka igen.
settings-secure-boot-step-press = När den blå skärmen visar { $screen }, tryck på valfri tangent. Du har en minut på dig.
settings-secure-boot-step-choose = Välj { $option }.
settings-secure-boot-step-confirm = Vid { $question }, välj { $yes }. { $no } är markerat först.
settings-secure-boot-step-password = Vid { $prompt }, skriv koden och tryck på { $key }. Inget visas medan du skriver.
settings-secure-boot-wrong-code = Om det står { $error }, välj { $ok } och skriv koden igen.

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Ta bort nycklarna när du startar om
settings-security-key-steps-remove-description = När du har startat om visas en blå skärm som frågar om att ta bort nycklar. Den väntar bara i 10 sekunder, så tryck på valfri tangent så fort den visas.
settings-security-key-enter = Enter
settings-security-key-code = Kod { $code }
settings-security-key-steps-remove-missed = Om du missar den startar datorn som vanligt och du kan försöka igen här.
settings-security-later = Senare
settings-security-restart-now = Starta om nu

## Security: hardware security level

settings-security-hardware = Maskinvarusäkerhet
settings-security-hardware-level-0 = Din maskinvara har få av de skydd som den skulle kunna ha
settings-security-hardware-level-1 = Din maskinvara har grundläggande skydd
settings-security-hardware-level-2 = Din maskinvara har de viktiga skydden
settings-security-hardware-level-3 = Din maskinvara är väl skyddad
settings-security-hardware-level-4 = Din maskinvara skyddar sig själv medan den körs
settings-security-hardware-level-5 = Din maskinvara skyddar sig själv och kan bevisa det
settings-security-hardware-description = { $summary }, nivå { $level } av { $highest }.
settings-security-hardware-next = För nästa nivå
settings-security-hardware-highest = Det här är den högsta nivån som finns.
settings-security-hardware-inactive = Inte aktivt just nu
settings-security-hardware-fix-maker = { $count ->
    [one] Bara datorns tillverkare kan lägga till det här, oftast med en firmwareuppdatering:
   *[other] Bara datorns tillverkare kan lägga till de här, oftast med en firmwareuppdatering:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Det här kan slås på i datorns firmwareinställningar:
   *[other] De här kan slås på i datorns firmwareinställningar:
}
settings-security-hardware-fix-system = { $count ->
    [one] Det här beror på hur systemet är konfigurerat:
   *[other] De här beror på hur systemet är konfigurerat:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Det här finns inte på den här datorn:
   *[other] De här finns inte på den här datorn:
}
settings-usb-mode = USB-enheter
settings-usb-mode-off = Tillåt alla
settings-usb-mode-while-locked = Vänta med nya enheter när datorn är låst
settings-usb-mode-no-drives = Inga USB-diskar
settings-usb-mode-known-only = Endast kända enheter
settings-usb-mode-off-description = Nya enheter fungerar direkt, även när datorn är låst
settings-usb-mode-while-locked-description = Enheter som ansluts när datorn är låst väntar tills du låser upp den
settings-usb-mode-no-drives-description = Diskar blockeras. En enhet som utger sig för att vara ett tangentbord fungerar fortfarande
settings-usb-mode-known-only-description = Nya enheter behöver en administratörs godkännande
settings-usb-known-only-title = Bara tillåta kända enheter?
settings-usb-known-only-warning = Det som är anslutet nu betraktas som betrott i den port det använder. Allt annat väntar på ett administratörslösenord, så låt ett betrott tangentbord vara anslutet.
settings-usb-known-only-confirm = Endast kända enheter
settings-usb-trusted = Kända enheter
settings-usb-trusted-hint = En enhet räknas bara som känd i den port där den tilläts.
settings-usb-trusted-count = { $count ->
    [one] En enhet
   *[other] { $count } enheter
}
settings-usb-waiting-count = { $count ->
    [one] En enhet väntar
   *[other] { $count } enheter väntar
}
settings-usb-trusted-none = Inga ännu
settings-usb-allow = Tillåt
settings-usb-allow-device = Tillåt { $device }
settings-usb-forget = Glöm
settings-usb-forget-device = Glöm { $device }
settings-encryption-pending = Policyns krav är inte uppfyllda

## Security: USB protection

## Device encryption

settings-encryption = Enhetskryptering
settings-encryption-not-encrypted = Av
settings-encryption-not-encrypted-reinstall = Av, och den här datorn kan bara krypteras genom att installera Luft igen
# Button that opens the steps to encrypt this computer
settings-encryption-turn-on = Slå på
settings-encryption-after-restart = Börjar kryptera när du startar om
settings-encryption-encrypting = Krypterar, { $percent } klart
settings-encryption-encrypting-paused = Krypteringen är pausad vid { $percent } tills datorn ansluts till ström
# Button that takes back the request to encrypt before the computer restarts
settings-encryption-dont-encrypt = Kryptera inte
settings-encryption-turn-on-title = Kryptera den här datorn
settings-encryption-turn-on-blocked = Den här datorn kan inte krypteras just nu
settings-encryption-turn-on-description = Dina filer ligger kvar där de är.
settings-encryption-check-in-place = Luft kan kryptera sin partition där den är.
settings-encryption-check-not-in-place = Lufts partition kan inte krypteras där den är. Installera Luft igen för att kryptera den.
settings-encryption-check-plugged-in = Datorn är ansluten till ström.
settings-encryption-check-on-battery = Anslut datorn till ström. Krypteringen tar en stund och bör inte avbrytas för att strömmen tar slut.
settings-encryption-save-key-title = Spara återställningsnyckeln
settings-encryption-save-key-description = Förvara den någon annanstans än på den här datorn.
settings-encryption-unlock-title = Så låses disken upp
settings-encryption-unlock-chip = Säkerhetschippet låser upp disken av sig själv när datorn startar, så länge inget ändrar hur den startar.
settings-encryption-unlock-passphrase = Välj en lösenfras som du skriver varje gång datorn startar.
settings-encryption-ready-title = Redo att kryptera
settings-encryption-summary-room = Luft gör plats på sin partition nu och börjar kryptera när du startar om.
settings-encryption-summary-background = Sedan krypteras disken i bakgrunden medan du använder datorn. Låt datorn vara ansluten till ström. Ett avbrott pausar bara krypteringen.
settings-encryption-summary-chip = Tills krypteringen är klar förvarar säkerhetschippet återställningsnyckeln, så du behöver inte ange något när du startar om.
settings-encryption-summary-recovery-key = Tills det är klart frågar den efter återställningsnyckeln vid start i stället för din lösenfras.
# Button, verb: starts encrypting this computer
settings-encryption-encrypt = Kryptera
settings-encryption-making-room = Gör plats
settings-encryption-unlocks-chip-pin = Låses upp med säkerhetschippet och din PIN-kod
settings-encryption-unlocks-chip = Låses upp av sig själv med säkerhetschippet
settings-encryption-unlocks-without-secure-boot = Kan begära återställningsnyckeln tills Secure Boot har konfigurerats
settings-encryption-unlocks-passphrase = Frågar efter din lösenfras vid start
settings-encryption-unlocks-security-key = Låses upp med din säkerhetsnyckel vid start
settings-encryption-unlocks-recovery-key = Frågar efter din återställningsnyckel vid start

## Device encryption: other drives

settings-encryption-drives = Andra diskar
settings-encryption-drives-hint = Kryptera andra diskar och USB-minnen i Diskar
settings-encryption-drive-encrypting = En disk krypteras, { $percent } klart
settings-encryption-drive-encrypting-paused = En disk krypteras, pausad vid { $percent }
settings-encryption-drive-decrypting = En disk dekrypteras, { $percent } klart
settings-encryption-drive-decrypting-paused = En disk dekrypteras, pausad vid { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } krypterad disk låses upp med den här datorn
   *[other] { $count } krypterade diskar låses upp med den här datorn
}

## Device encryption: unlocking the disk

settings-encryption-starts-differently = Datorn startar på ett annat sätt nu
settings-encryption-starts-differently-description = Inställningarna för Secure Boot har ändrats, så disken begärde sin återställningsnyckel. Om det var du som ändrade dem kan du bekräfta det så att disken låses upp automatiskt igen.
settings-encryption-confirm = Bekräfta
settings-encryption-asked-recovery-key = Disken bad om sin återställningsnyckel
settings-encryption-relink-description = Koppla säkerhetschippet igen så att disken låses upp av sig själv
settings-encryption-relink = Koppla igen
settings-encryption-chip-unlock = Lås upp med säkerhetschippet
settings-encryption-chip-unlock-on = Så länge inget ändrar hur datorn startar
settings-encryption-chip-unlock-off = Så att du slipper skriva en lösenfras vid start
settings-encryption-pin = PIN-kod vid start
settings-encryption-change = Ändra
settings-encryption-add-pin-row = Lägg till en PIN-kod vid start
settings-encryption-add-pin-row-description = Håller disken låst även om någon tar datorn
settings-encryption-add-pin = Lägg till PIN-kod
settings-encryption-new-key-description = Disken hade ingen återställningsnyckel än. Förvara den här på en annan plats än på datorn.
settings-encryption-stop-chip-title = Vill du sluta låsa upp med säkerhetschippet?
settings-encryption-stop-chip-passphrase = Datorn frågar efter din lösenfras varje gång den startar.
settings-encryption-stop-chip-recovery-key = Datorn frågar efter din återställningsnyckel varje gång den startar, så ha den nära till hands.
settings-encryption-stop-chip = Sluta låsa upp
settings-encryption-remove-pin-title = Vill du ta bort PIN-koden?
settings-encryption-remove-pin-description = Disken låses automatiskt upp igen när datorn startar.
settings-encryption-remove-pin = Ta bort PIN-kod
settings-encryption-unlock-disk-title = Lås upp din disk
settings-encryption-unlock-disk-description = Den här ändringen kräver din återställningsnyckel eller lösenfrasen du skriver när datorn startar.
settings-encryption-unlock-disk-field = Återställningsnyckel eller lösenfras

## Device encryption: security chip and PIN

settings-encryption-ask-pin = Fråga också efter en PIN-kod
settings-encryption-chip-setup-description = Disken låses upp automatiskt vid start, så du behöver inte längre skriva en lösenfras först.
settings-encryption-add-pin-title = Lägg till en PIN-kod
settings-encryption-add-pin-description = Du skriver PIN-koden varje gång datorn startar. Utan den förblir disken låst, även om någon tar hela datorn.
settings-encryption-change-pin-title = Ändra PIN-kod
settings-encryption-change-pin-description = Du skriver den nya PIN-koden varje gång datorn startar.
settings-encryption-change-pin = Ändra PIN-kod
settings-encryption-relink-title = Koppla säkerhetschippet igen
settings-encryption-relink-pin-description = Skriv PIN-koden du vill använda vid start.
settings-encryption-ask-pin-step = Lägger till ett steg vid start.
settings-encryption-pin-field = PIN-kod
settings-encryption-new-pin-field = Ny PIN-kod
settings-encryption-pin-length = { $min } till { $max } siffror
settings-encryption-pin-digits-only = Använd bara siffror
settings-encryption-pin-too-short = { $min ->
    [one] Använd minst { $min } siffra
   *[other] Använd minst { $min } siffror
}
settings-encryption-pin-too-long = { $max ->
    [one] Använd högst { $max } siffra
   *[other] Använd högst { $max } siffror
}
settings-encryption-pins-differ = PIN-koderna matchar inte
settings-encryption-confirm-field = Bekräfta
settings-encryption-type-again = Skriv den igen

## Recovery key

settings-recovery-title = Återställningsnyckel
settings-recovery-description = Ger dig åtkomst om disken inte kan låsas upp automatiskt
settings-recovery-show = Visa
settings-recovery-replace = Ersätt
settings-recovery-older-description = Ersätt den med en ny nyckel på 12 ord som är lättare att skriva
settings-recovery-replace-title = Vill du ersätta återställningsnyckeln?
settings-recovery-replace-description = Den nuvarande nyckeln slutar fungera och du får en ny att spara.
settings-recovery-replace-key = Ersätt nyckeln
settings-recovery-shown-title = Din återställningsnyckel
settings-recovery-shown-description = Skriv den om datorn någon gång frågar efter en återställningsnyckel vid start. Förvara en kopia någon annanstans än på den här datorn.
settings-recovery-fresh-title = Spara den nya återställningsnyckeln
settings-recovery-fresh-description = Den tidigare nyckeln fungerar inte längre. Förvara den här på papper eller i en lösenordshanterare.

## Passwords and keys (the keyring)

settings-passwords-title = Lösenord och nycklar
settings-passwords-not-running = Dina sparade lösenord och nycklar är inte tillgängliga just nu
settings-passwords-locked = Låst
settings-passwords-contents = { $count ->
    [0] Inget sparat än
    [one] { $count } lösenord eller nyckel
   *[other] { $count } lösenord och nycklar
}
settings-passwords-protected-chip = Skyddas av ditt lösenord och säkerhetschippet
settings-passwords-protected = Skyddas av ditt lösenord
settings-passwords-unlock = Lås upp
settings-passwords-lock = Lås
settings-passwords-seal-title = Försegla med säkerhetschippet
settings-passwords-seal-description = Kopior av dem kan inte öppnas på en annan dator
settings-passwords-seal = Försegla
settings-passwords-fingerprint-on = Låses upp med ditt fingeravtryck
settings-passwords-fingerprint-on-description = När du loggar in med det låses även dina lösenord upp
settings-passwords-fingerprint = Lås upp med fingeravtryck
settings-passwords-fingerprint-description = Lägg först till ett fingeravtryck i Användare
settings-passwords-pin = Fråga efter en PIN-kod efter fingeravtrycket
settings-passwords-pin-locked = Lås upp dina lösenord och nycklar för att ändra detta
settings-passwords-pin-description = Så att ett fingeravtryck inte ensamt kan låsa upp dem
settings-passwords-lock-with-screen = Lås tillsammans med skärmen
settings-passwords-apps = Inloggningar och aktivitet i appar
settings-passwords-apps-locked = Lås upp dina lösenord och nycklar för att se dem
settings-passwords-apps-description = Vad appar sparar här och när de använde det
settings-passwords-apps-allowed = Vilka appar som får använda dina lösenord
settings-passwords-apps-allowed-hint = Ställs in i Appar

## Passwords and keys: apps with access

settings-passwords-stores = Inloggningar i appar
settings-passwords-stores-count = { $count ->
    [one] { $count } sparad inloggning
   *[other] { $count } sparade inloggningar
}
settings-passwords-forget = Glöm
settings-passwords-forget-for = Fler alternativ för { $app }
settings-passwords-forget-title = Vill du glömma det { $app } har sparat?
settings-passwords-forget-description = { $app } förlorar inloggningarna som sparats här, så du kan behöva logga in i appen igen.

## Passwords and keys: recent access

settings-passwords-history = Senaste åtkomst
settings-passwords-history-read = { $app } använde ”{ $item }”
settings-passwords-history-read-unnamed = { $app } använde ett sparat lösenord
settings-passwords-history-saved = { $app } sparade ”{ $item }”
settings-passwords-history-saved-unnamed = { $app } sparade ett lösenord
settings-passwords-history-deleted = { $app } raderade ”{ $item }”
settings-passwords-history-deleted-unnamed = { $app } raderade ett sparat lösenord
settings-passwords-history-denied = { $app } fick inte använda ”{ $item }”
settings-passwords-history-denied-unnamed = { $app } fick inte använda ett sparat lösenord
settings-passwords-history-signed = { $app } signerade med ”{ $item }”
settings-passwords-history-signed-unnamed = { $app } signerade med ett sparat lösenord
settings-passwords-history-clear = Rensa historik
settings-passwords-history-clear-button = Rensa
settings-passwords-history-clear-title = Vill du rensa senaste åtkomst?
settings-passwords-history-clear-confirm = Dina sparade lösenord och nycklar förblir oförändrade.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-nycklar
settings-passwords-ssh-unnamed = Namnlös nyckel
settings-passwords-ssh-in-chip = Förvaras i säkerhetschippet
settings-passwords-ssh-put-away = Lägg undan
settings-passwords-ssh-load = Läs in
settings-passwords-ssh-added = Tillagd { $when }
settings-passwords-ssh-confirm = Fråga före varje användning
settings-passwords-ssh-more = Fler alternativ för { $name }
settings-passwords-ssh-copy-public = Kopiera publik nyckel
settings-passwords-ssh-confirm-label = Fråga före varje användning av { $name }
settings-passwords-ssh-add-row = Lägg till en nyckel
settings-passwords-ssh-remove-title = Vill du ta bort ”{ $name }”?
settings-passwords-ssh-remove-chip = Den finns bara i den här datorns säkerhetschip, så den försvinner för gott. Servrar som bara godtar den här nyckeln släpper inte längre in dig med den.
settings-passwords-ssh-remove-description = Servrar som bara godtar den här nyckeln släpper inte längre in dig med den. Det går inte att ångra.
settings-passwords-ssh-add-title = Lägg till en SSH-nyckel
settings-passwords-ssh-add-description = En ny nyckel skapas på den här datorn. Kopiera den offentliga nyckeln till servrarna du vill logga in på.
settings-passwords-ssh-name = Namn
settings-passwords-ssh-name-placeholder = Till exempel jobbdatorn
settings-passwords-ssh-chip = Förvara den i säkerhetschippet
settings-passwords-ssh-chip-description = Den kan aldrig kopieras från den här datorn, inte ens av dig
settings-passwords-ssh-chip-unsupported = Den här datorns säkerhetschip kan inte förvara SSH-nycklar
settings-passwords-ssh-type = Typ av nyckel
settings-passwords-ssh-type-hybrid = Bara servrar med OpenSSH 10.6 eller senare accepterar den
settings-passwords-ssh-add = Lägg till nyckel
settings-remote-login = Fjärrinloggning
    .description = Använd datorns terminal och filer från en annan enhet via SSH.
settings-remote-login-off = Av
settings-remote-login-on-home = På för enheter i hemnätverk
settings-remote-login-on-everywhere = På för enheter i alla nätverk
settings-remote-login-after-start = När datorn har startat måste du logga in på den en gång innan du ansluter.
settings-remote-login-turn-on-title = Slå på fjärrinloggning?
settings-remote-login-turn-on-description = Alla med en nyckel du lägger till kan då styra datorn från en annan enhet med dina rättigheter. Till en början kan bara ditt konto logga in och bara med en nyckel.
settings-remote-login-addresses = Adresser
settings-remote-login-reachable = Nåbar på
settings-remote-login-host-keys = Datorns nycklar
settings-remote-login-host-keys-explained = Första gången en enhet ansluter visar SSH ett fingeravtryck. Det ska vara ett av dessa. Annars utger sig något för att vara den här datorn, så fortsätt inte.
settings-remote-login-keys = Nycklar som får logga in
settings-remote-login-key-unnamed = Nyckel utan namn
settings-remote-login-key-more = Fler alternativ för { $name }
settings-remote-login-key-copy-fingerprint = Kopiera fingeravtryck
settings-remote-login-kind-security-key = { $kind } på en säkerhetsnyckel
settings-remote-login-key-remove-title = Ta bort ”{ $name }”?
settings-remote-login-key-remove-description = Enheten med den här nyckeln kan inte längre logga in. Den som redan är inloggad med den förblir ansluten tills anslutningen stängs.
settings-remote-login-key-add = Lägg till en nyckel
settings-remote-login-key-add-title = Lägg till en nyckel
settings-remote-login-key-add-description = Klistra in den publika nyckeln för enheten som ska ansluta eller välj dess .pub-fil. Om enheten saknar en nyckel kan du skapa en med ssh-keygen.
settings-remote-login-key = Publik nyckel
settings-remote-login-key-choose = Välj en fil…
settings-remote-login-key-add-button = Lägg till nyckel
settings-remote-login-account-label = Låt { $account } logga in via SSH
settings-remote-login-safety = Vem får ansluta
settings-remote-login-passwords = Tillåt lösenord
settings-remote-login-passwords-title = Tillåta inloggning med lösenord?
settings-remote-login-passwords-warning = Alla som känner till eller gissar lösenordet till ett av kontona ovan kan då logga in från en annan enhet. Tillåt bara detta för en enhet som inte kan använda en nyckel.
settings-remote-login-passwords-allow = Tillåt lösenord
settings-remote-login-public = Även på offentliga nätverk
settings-remote-login-public-title = Tillåta anslutningar på offentliga nätverk?
settings-remote-login-public-warning = Enheter på offentliga nätverk, till exempel på kaféer, hotell och flygplatser, kan då se att datorn tar emot SSH-anslutningar och försöka logga in. Bara nycklarna du lagt till ger åtkomst.
settings-remote-login-public-allow = Tillåt
settings-remote-login-sessions = Inloggade nu
settings-remote-login-session = { $account } från { $address }
settings-remote-login-session-since = Inloggad { $when }
settings-remote-login-disconnect = Koppla från
settings-remote-login-disconnect-title = Koppla från { $account } på { $address }?
settings-remote-login-disconnect-description = Anslutningen avslutas direkt tillsammans med allt som körs i den. Personen kan logga in igen med sin nyckel.
settings-sharing = Delning av skärm och inmatning
settings-sharing-apps = Appar med åtkomst
settings-sharing-empty = Ingen app har åtkomst. Appar frågar första gången de behöver den.
settings-sharing-can-screen = Kan se din skärm
settings-sharing-can-control = Kan se din skärm och använda musen och tangentbordet
settings-sharing-can-input = Kan använda musen och tangentbordet
settings-sharing-can-windows-see = Kan se dina öppna fönster
settings-sharing-can-windows-use = Kan se och styra dina öppna fönster
settings-sharing-can-windows-record = Kan spela in dina fönster och visa anteckningar över spel
settings-sharing-active = Delar just nu
settings-sharing-allowed-since = Tillåtet { $when }
settings-sharing-unknown-app = En app utan namn
settings-tandem = Tandem
settings-tandem-description = Låt agenter be om att få se och styra appar.
settings-sharing-can-windows-private = Kan använda appar på en privat skärm
settings-sharing-revoke = Återkalla åtkomst
settings-sharing-revoke-title = Stoppa åtkomsten för { $app }?
settings-sharing-revoke-description = Appen måste fråga igen innan den kan göra detta.
settings-sharing-revoke-active = Delningen stoppas direkt och appen måste fråga igen innan den kan göra detta.
settings-developer-tools = Utvecklarverktyg
settings-developer-tools-description = Öppnar textkonsoler och tillåter testning av tillägg
settings-developer-tools-title = Slå på utvecklarverktyg?
settings-developer-tools-warning = Textkonsoler öppnas med Ctrl+Alt+F3 och tangenterna intill. Där kan alla vid datorn logga in med ett kontos lösenord och gå förbi inloggningsskärmen. Låt detta vara avstängt om du inte utvecklar appar för Luft.
settings-recovery-check = Kontrollera
settings-recovery-check-title = Kontrollera din återställningsnyckel
settings-recovery-check-description = Skriv återställningsnyckeln från kopian du sparade. Ingenting ändras på datorn.
settings-recovery-check-description-stored = Skriv återställningsnyckeln från kopian du sparade eller lämna fältet tomt för att kontrollera kopian som datorn förvarar. Ingenting ändras på datorn.
settings-recovery-check-field = Återställningsnyckel
settings-recovery-check-works = Den här nyckeln låser upp din disk. Förvara den där du hittade den.
settings-recovery-check-works-older = Den här nyckeln låser upp disken men är av en äldre typ. Ersätt den med en nyckel på 12 ord och spara den nya.
settings-recovery-check-fails = Den här nyckeln låser inte upp din disk. Kontrollera om du skrivit fel eller ersätt den med en ny nyckel och spara den.
settings-usb-turn-off-title = Tillåta USB-enheter direkt?
settings-usb-turn-off-warning = Allt som ansluts medan datorn är låst fungerar då direkt, även en enhet som utger sig för att vara ett tangentbord.
settings-usb-turn-off = Tillåt direkt
settings-security-secure-boot-off-description = Din disk är krypterad men Secure Boot är avstängt, så inget kontrollerar vad som startar före Luft. Aktivera funktionen i datorns inställningar för fast programvara.
settings-encryption-chip-needs-secure-boot = Aktivera Secure Boot i datorns inställningar för fast programvara så att disken kan låsas upp automatiskt
settings-privacy-more = Fler integritetsinställningar
settings-homes-title = Krypterade konton
settings-homes-signed-in = Ditt inloggningslösenord låser upp dina filer och installerade paket.
settings-homes-trusted = Om starten ändras behöver du din återställningsnyckel för att logga in.
settings-homes-add = Lägg till konto
settings-homes-add-open = Lägg till konto…
settings-homes-name = Användarnamn
settings-homes-handover = Ange ditt lösenord och låt sedan den nya användaren slutföra konfigurationen av sitt konto.
settings-homes-choose-password = Välj ett lösenord för { $user }.
settings-homes-retire = Ta bort konto
settings-homes-retire-open = Ta bort konto…
settings-homes-archive = { $user } förlorar åtkomsten. Filerna finns kvar på datorn om du inte också raderar dem.
settings-homes-retire-delete = Ta bort konto och radera filer
settings-homes-kept = Kontot har tagits bort och filer på { $size } har behållits
settings-homes-restore = Återställ konto
settings-homes-restore-open = Återställ konto…
settings-homes-restore-help = { $user } får tillbaka sitt konto och sina filer och loggar in med sitt tidigare lösenord.
settings-homes-their-password = Lösenord för { $user }
settings-homes-erase = Radera filer
settings-homes-erase-open = Radera filer…
settings-homes-erase-warning = Filerna som { $user } lämnade på datorn raderas permanent.
settings-homes-reset = Återställ lösenord
settings-homes-reset-open = Återställ lösenord…
settings-homes-reset-warning = Använd återställningsnyckeln för { $user }. Det gamla lösenordet kan fortfarande behövas för sparade lösenord.
settings-homes-create = Skapa återställningsnyckel
settings-homes-create-open = Skapa återställningsnyckel…
settings-homes-remove = Ta bort återställningsnyckel
settings-homes-remove-open = Ta bort återställningsnyckel…
settings-homes-remove-warning = Om du glömmer lösenordet kan du förlora åtkomsten till dina filer.
settings-homes-need-key = Skapa först din återställningsnyckel för att kräva betrodd start.
settings-homes-missing = De här personerna behöver en återställningsnyckel innan du kan kräva betrodd start. { $users }
settings-homes-request = Be användarna skapa en nyckel
settings-homes-request-help = Alla som saknar en återställningsnyckel får en påminnelse när de loggar in.
settings-homes-requested = Påminnelser schemalagda
settings-homes-password = Ditt lösenord
settings-homes-replace = Ersätt återställningsnyckel
settings-homes-replace-open = Ersätt återställningsnyckel…
settings-homes-fingerprint = Fingeravtryck vid start
settings-homes-fingerprint-open = Fingeravtryck vid start…
settings-homes-fingerprint-help = Tillåt dina nuvarande fingeravtryck att låsa upp hemkatalogen efter en betrodd start.
settings-homes-allow-fingerprint = Tillåt
settings-homes-forget-fingerprint = Stäng av
settings-homes-reseal = Godkänn den här starten
settings-homes-reseal-open = Godkänn den här starten…
settings-homes-key = Din återställningsnyckel
settings-homes-user-key = Återställningsnyckel för { $user }
settings-homes-check = Kontrollera de 12 orden och deras ordning.
settings-homes-backup = Spara nyckeln innan du fortsätter. Den tillhör { $user }.
settings-homes-continue = Fortsätt
settings-homes-enable = Kräv betrodd start
settings-homes-enable-open = Kräv betrodd start…
settings-homes-lockout = Om TPM slutar fungera eller starten ändras räcker inte lösenordet. Förvara återställningsnyckeln säkert. Du kan inte ångra detta i Inställningar.
