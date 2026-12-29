organization-managed-lock-on = Skärmen låses när den släcks
organization-managed-lock-off = Skärmen låses inte när den släcks
organization-managed-screen-off = Skärmen släcks efter { $duration } utan användning
organization-managed-screen-stays-on = Skärmen förblir på
organization-managed-lock-after = Skärmen låses { $duration } efter att den släckts
organization-managed-lock-at-once = Skärmen låses så fort den släcks
organization-managed-updates-daily = Luft söker efter uppdateringar varje dag
organization-managed-updates-weekly = Luft söker efter uppdateringar varje vecka
organization-managed-updates-never = Luft söker inte efter uppdateringar automatiskt
organization-managed-download-on = Uppdateringar hämtas i bakgrunden
organization-managed-download-off = Uppdateringar hämtas inte i bakgrunden
organization-managed-channel-stable = Luft får stabila versioner
organization-managed-channel-nightly = Luft får nattliga utvecklingsversioner
organization-managed-system-packages = Systempaket kan inte läggas till
organization-managed-package-sources = Programvarukällor kan inte läggas till
organization-managed-app-sources = Appar får endast komma från { $sources }
organization-managed-no-apps = Inga appar kan installeras
organization-managed-developer-on = Utvecklarverktygen förblir aktiverade
organization-managed-developer-off = Utvecklarverktygen förblir avstängda
organization-managed-unreviewed-extensions = Tillägg som ingen har granskat körs inte
organization-managed-encryption = Lufts disk måste vara krypterad
organization-managed-home-networks = Alla nätverk räknas som offentliga
organization-managed-public-access = Ingenting på datorn kan nås från offentliga nätverk
organization-managed-open-ports = Inga portar kan öppnas för tjänster
organization-managed-accounts = Konton kan inte läggas till eller tas bort och kan inte få administratörsbehörighet
organization-managed-automatic-sign-in = Ingen loggas in automatiskt
organization-managed-remote-login-off = Fjärrinloggning förblir avstängd
organization-managed-remote-login-keys = Fjärrinloggning kräver nycklar och tillåter inte lösenord
organization-managed-nearby-no-one = Ingen i närheten kan skicka till datorn
organization-managed-nearby-your-devices = Endast dina egna enheter kan skicka till datorn
organization-managed-nearby-everyone = Alla i närheten kan skicka till datorn
organization-managed-crash-reports-always = Kraschrapporter skickas alltid
organization-managed-crash-reports-never = Kraschrapporter skickas aldrig
organization-managed-sign-in-ways = Inloggning sker med { $ways }
organization-managed-security-keys = Endast säkerhetsnycklar som organisationen valt kan läggas till
organization-managed-key-attestation = Säkerhetsnycklar måste styrka vem som tillverkat dem
organization-managed-card-issuers = Endast organisationens smartkort kan läggas till
organization-managed-taken-out-lock = Datorn låses när ett smartkort tas ut
organization-managed-taken-out-sign-out = Användaren loggas ut när ett smartkort tas ut
organization-managed-administrators = Administratörer styrker sin identitet med { $ways }
organization-managed-way-security-key = en säkerhetsnyckel
organization-managed-way-smart-card = ett smartkort
organization-managed-way-fingerprint = ett fingeravtryck
organization-managed-way-password = ett lösenord
organization-managed-usb-off = USB-skyddet är avstängt
organization-managed-usb-while-locked = USB-enheter får vänta medan datorn är låst
organization-managed-usb-no-drives = USB-enheter för lagring får inte användas
organization-managed-usb-known-only = Endast USB-enheter som någon har godkänt får användas
organization-managed-usb-read-only = USB-lagringsenheter kan läsas men inte ändras
organization-managed-erase-everyone = Alla vid datorn kan radera allt
organization-managed-erase-no-one = Ingen kan radera allt
organization-managed-camera = Kamerorna är avstängda
organization-managed-microphone = Mikrofonerna är avstängda
organization-managed-bluetooth = Bluetooth är avstängt
organization-managed-screenshots = Skärmbilder är avstängda
organization-managed-recording = Skärminspelning och skärmdelning är avstängda
organization-managed-networks = { $count ->
    [one] Ett nätverk har konfigurerats för alla
   *[other] { $count } nätverk har konfigurerats för alla
}
organization-managed-certificates = { $count ->
    [one] Programmen litar på en av organisationens certifikatutfärdare
   *[other] Programmen litar på { $count } av organisationens certifikatutfärdare
}
organization-managed-printers = { $count ->
    [one] En skrivare har lagts till för alla
   *[other] { $count } skrivare har lagts till för alla
}
organization-managed-wallpaper = Alla får samma bakgrundsbild
organization-managed-time-zone = Tidszonen är { $zone }
organization-managed-language = Luft visas på { $language }
organization-managed-hidden-settings = { $count ->
    [one] En sida i Inställningar är dold
   *[other] { $count } sidor i Inställningar är dolda
}
organization-managed-hidden-apps = { $count ->
    [one] En app är dold
   *[other] { $count } appar är dolda
}
organization-managed-blocked-apps = { $count ->
    [one] En app kan bara öppnas av administratörer
   *[other] { $count } appar kan bara öppnas av administratörer
}
organization-managed-installed-apps = { $count ->
    [one] En app läggs till för alla
   *[other] { $count } appar läggs till för alla
}
organization-managed-downloaded = Endast apparna som följer med datorn körs
organization-managed-kiosk-app = { $account } loggas in automatiskt och visar en app i helskärm
organization-managed-kiosk-site = { $account } loggas in automatiskt och visar endast { $site }
organization-managed-kiosk-reset-after = Kiosken återställs efter { $duration } utan användning
organization-managed-kiosk-reset-at = Kiosken återställs varje dag kl. { $time }
organization-managed-one-app = { $count ->
    [one] Ett konto kan bara öppna apparna som organisationen valt
   *[other] { $count } konton kan bara öppna apparna som organisationen valt
}
organization-managed-one-app-documents = Appar på de kontona kan bara öppna och spara filer i Dokument
organization-managed-one-app-files-off = Appar på de kontona kan inte öppna eller spara filer
organization-managed-trusted-startup = Betrodd start och en personlig återställningsnyckel krävs
organization-managed-recovery-key = Alla måste behålla en personlig återställningsnyckel
