

developer-cancel = Avbryt

developer-done = Klar

developer-try-again = Försök igen

developer-show = Visa

developer-invite = Bjud in…

developer-invite-send = Bjud in

developer-invite-someone = Bjud in någon

developer-nothing-yet = Ingenting ännu

developer-not-proven = Ännu inte styrkt

developer-copy-link = Kopiera länken

developer-copied = Kopierad

developer-offline-cached = Offline, visar det som { -schelf } läste senast

developer-problem-offline = Du är offline eller så gick det inte att nå schelf.store.

developer-problem-signed-out = Din inloggning på schelf.store har avslutats.

developer-invite-only = Endast på inbjudan

developer-back-to-store = Tillbaka till butiken

developer-status-uploading = Laddar upp

developer-status-checking = Kontrollerar

developer-status-failed = Behöver åtgärdas

developer-status-in-review = Under granskning

developer-status-changes-requested = Ändringar begärda

developer-status-rejected = Avvisad

developer-status-rolling-out = Görs tillgänglig stegvis

developer-status-live = Publicerad

developer-status-withdrawn = Tillbakadragen

developer-status-pulled = Stoppad av { -schelf }

developer-check-namespace = Namnrymd

developer-check-version = Version

developer-check-platforms = System

developer-check-files = Filer

developer-check-attestation = Byggets ursprung

developer-check-listing = Presentation

developer-check-permissions = Behörigheter

developer-check-impersonation = Namn och ikon

developer-check-extension = Tilläggets manifest

developer-check-malware = Skanning efter skadlig kod

developer-check-inspection = Vad appen kan göra

developer-check-diff = Ändringar i källkoden

developer-check-licence = Licens

developer-platform-linux = Linux

developer-platform-linux-arm = Linux på Arm

developer-platform-windows = Windows

developer-platform-windows-arm = Windows på Arm

developer-platform-macos-apple = macOS på Apple Silicon

developer-platform-macos-intel = macOS på Intel

developer-platform-macos = macOS

developer-platform-android = Android

developer-platform-any = Alla system

developer-platform-luft = { -luft }

developer-platform-luft-arm = { -luft } på Arm

developer-rollout-everyone = Alla har fått den

developer-rollout-paused = Pausad vid { $percent }

developer-rollout-share = { $percent } av användarna

developer-approval-done = Godkänt och klart.

developer-approval-failed = Godkänt, men allt slutfördes inte.

developer-approval-cancelled = Begäran avbröts.

developer-approval-expired = Begäran hann löpa ut innan den godkändes.

developer-approval-passkey = Godkänn i webbläsaren med din inloggningsnyckel.

developer-approval-browser = Godkänn i webbläsaren.

developer-approval-open-again = Öppna sidan igen

developer-page-tools = Kommandoradsverktyg

developer-page-members = Medlemmar

developer-page-verification = Verifiering

developer-page-domain = Hämtningsdomän

developer-tabs-label = Projekt

developer-tab-overview = Översikt

developer-tab-releases = Utgåvor

developer-tab-stats = Statistik

developer-tab-channels = Kanaler

developer-tab-people = Personer

developer-tab-files = Filer

developer-domain-proving = Väntar på TXT-posten

developer-domain-connecting = Ansluter

developer-domain-active = Tillhandahåller hämtningslänkar

developer-domain-paused = Pausad

developer-domain-checked = kontrollerad { $when }

developer-domain-record = { $type }-post för { $name }

developer-domain-copy-value = Kopiera värdet

developer-domain-check-again = Kontrollera igen

developer-domain-checked-again = Domänen har kontrollerats igen

developer-domain-default = Hämtningslänkar finns på dl.schelf.store

developer-domain-use = Använd en domän…

developer-domain-stop-using = Sluta använda { $domain }

developer-domain-stop = Stoppa

developer-domain-serve = Tillhandahåll hämtningar på { $domain }

developer-domain-stop-serving = Sluta tillhandahålla hämtningar på din domän

developer-domain-dialog-title = Använd din egen domän

developer-domain-dialog-description = En under en domän du äger, till exempel get.example.com.

developer-domain-field = Domän

developer-domain-placeholder = get.example.com

developer-domain-continue = Fortsätt

developer-overview-latest = Senaste utgåva

developer-overview-latest-on = { $version } på { $channel }

developer-overview-published = Publicerad { $date }

developer-overview-each-channel = På varje kanal

developer-overview-channel-live = { $version } · { $rollout }

developer-overview-channel-ended = Avslutad, användarna flyttades till { $channel }

developer-overview-channel-empty = Ingen har fått något ännu

developer-overview-project = Projekt

developer-overview-installs-week = Installationer den här veckan

developer-overview-page = Sida

developer-overview-open = Öppna

developer-overview-visibility = Synlighet

developer-overview-listed = Listad

developer-overview-unlisted = Olistad

developer-overview-source = Källa

developer-overview-visit = Besök

developer-overview-publishes-from = Publicerar från

developer-overview-workflow = { $repository }, { $workflow }

developer-overview-workflow-environment = { $repository }, { $workflow }, { $environment }

developer-overview-licence = Licens

developer-overview-privacy = Integritet

developer-overview-privacy-facts =
    { $telemetry ->
        [opt-in] Användningsdata om användarna aktiverar det
        [opt-out] Användningsdata om användarna inte avaktiverar det
       *[none] Inga användningsdata
    }, { $ads ->
        [yes] visar annonser
       *[no] inga annonser
    }, { $ai ->
        [on-device] AI på datorn
        [online] AI-funktioner online
       *[none] inga AI-funktioner
    }

developer-releases-every-channel = Alla kanaler

developer-releases-channel = Kanal

developer-releases-facts =
    { $promoted ->
        [yes] { $channel } · { $date } · från en annan kanal
       *[no] { $channel } · { $date }
    }

developer-releases-empty = Utgåvor visas här när publiceringsflödet skickar en.

developer-stats-days =
    { $count ->
        [one] { $count } dag
       *[other] { $count } dagar
    }

developer-stats-period = Period

developer-stats-measure = Mått

developer-stats-downloads = Hämtningar

developer-stats-installs = Installationer

developer-stats-updates = Uppdateringar

developer-stats-busiest = På den mest aktiva dagen

developer-stats-by-version = Efter version

developer-stats-by-system = Efter system

developer-stats-by-source = Efter källa

developer-source-app = Schelf

developer-source-cli = Kommandorad

developer-source-sabine = Appen själv

developer-source-other = Annan källa

developer-stats-chart =
    { $downloads ->
        [yes] Hämtningar och uppdateringar per dag
       *[no] Installationer och uppdateringar per dag
    }

developer-stats-chart-day =
    { $downloads ->
        [yes]
            { $date }: { $installs ->
                [one] { $installs } hämtning
               *[other] { $installs } hämtningar
            }, { $updates ->
                [one] { $updates } uppdatering
               *[other] { $updates } uppdateringar
            }
       *[no]
            { $date }: { $installs ->
                [one] { $installs } installation
               *[other] { $installs } installationer
            }, { $updates ->
                [one] { $updates } uppdatering
               *[other] { $updates } uppdateringar
            }
    }

developer-channels-facts =
    { $gradual ->
        [yes] Når användarna stegvis
       *[no] Når alla på en gång
    }{ $keep ->
        [0] { "" }
       *[other] , behåller de senaste { $keep }
    }{ $ended ->
        [yes] , avslutades till { $endedInto }
       *[no] { "" }
    }

developer-channels-people = Personer

developer-channels-where = Kanaler anges under [channels] i schelf.toml.

developer-people-invited-by = Inbjuden av { $by }, { $date }

developer-people-remove = Ta bort

developer-people-nobody = Ingen ännu

developer-people-tokens = Hämtningstoken

developer-people-last-used = Senast använd { $date }

developer-people-not-used = Inte använd ännu

developer-people-revoke = Återkalla

developer-people-revoke-title = Återkalla { $name }?

developer-people-revoke-description = Allt som använder den slutar få den här kanalen.

developer-people-revoked = { $name } fungerar inte längre

developer-people-remove-title = Ta bort { $name }?

developer-people-remove-description = Personen behåller det som installerats och återgår till offentliga utgåvor.

developer-people-removed = { $name } kan inte längre hämta den

developer-people-invite-title = Bjud in till { $channel }

developer-people-invite-description = schelf.store skickar ett mejl till personen efter att du godkänt det i webbläsaren.

developer-people-email = E-postadress

developer-people-email-placeholder = name@example.com

developer-people-invite-approval = Bjud in { $email }

developer-files-parts = Delar

developer-files-part = { $files } · { $systems }

developer-files-installs = Installerar { $tool }

developer-files-systems = System

developer-files-links = Hämtningslänkar

developer-files-newest = Nyaste utgåva

developer-files-json = Som JSON

developer-files-feed = Uppdateringsflöde

developer-files-feed-part = Uppdateringsflöde för { $part }

developer-tools-short-resolves = Installeras även med sitt kortnamn

developer-tools-short-paused = Kortnamnet fungerar igen när utgivaren har verifierats

developer-tools-short-free = Kortnamnet är ledigt

developer-tools-short-taken = Kortnamnet tillhör en annan utgivare

developer-tools-short-reserved = Kortnamnet är reserverat för systemet

developer-tools-facts = { $address } · { $short }

developer-tools-copy-install = Kopiera installationskommandot

developer-tools-copy-schelf = Kopiera schelf-kommandot

developer-tools-part = { $project }, delen { $part }

developer-tools-empty = En del med tool = "name" i sin schelf.toml blir ett kommandoradsverktyg.

developer-role-owner = Ägare

developer-role-admin = Administratör

developer-role-developer = Utvecklare

developer-members-role = Roll

developer-members-since = { $email } · medlem sedan { $date }

developer-members-more = Fler alternativ för { $name }

developer-members-make =
    { $role ->
        [admin] Gör till administratör
       *[developer] Gör till utvecklare
    }

developer-members-make-approval =
    { $role ->
        [admin] Gör { $name } till administratör
       *[developer] Gör { $name } till utvecklare
    }

developer-members-remove = Ta bort

developer-members-remove-approval = Ta bort { $name }

developer-members-invited = Inbjuden

developer-members-invite-facts = { $role }, till { $date }

developer-members-invite-facts-by = { $role }, till { $date }, från { $by }

developer-members-take-back = Dra tillbaka

developer-members-take-back-title = Dra tillbaka inbjudan till { $who }?

developer-members-take-back-description = Länken i personens e-post slutar fungera.

developer-members-taken-back = Inbjudan till { $who } har dragits tillbaka

developer-members-invite-title = Bjud in till { $publisher }

developer-members-who = E-postadress eller GitHub-användarnamn

developer-members-who-placeholder = name@example.com eller @username

developer-members-invite-approval = Bjud in { $who }

developer-verification-draft = Påbörjad, ännu inte inskickad

developer-verification-open = Väntar på granskare

developer-verification-more-requested = Granskaren har begärt mer information

developer-verification-approved = Godkänd

developer-verification-rejected = Nekad

developer-verification-revoked = Återkallad

developer-verification-decided = { $status } { $date }

developer-verification-gives-mark = En bock bredvid namnet på varje sida

developer-verification-gives-short = Kortnamn för verktyg, som sch add lumi

developer-verification-gives-extensions = Tillägg som får köras inuti { -luft }

developer-verification-gives-domain = Hämtningslänkar på en egen domän

developer-verification-verified = { $publisher } är verifierad

developer-verification-unverified = { $publisher } är inte verifierad

developer-verification-open-browser = Öppna i webbläsaren

developer-verification-continue-browser = Fortsätt i webbläsaren

developer-verification-start-browser = Börja i webbläsaren

developer-verification-reason = Granskarens motivering

developer-verification-legal-name = Juridiskt namn

developer-verification-proven-by =
    { $proof ->
        [well-known] Styrkt med en fil på webbplatsen
        [dns] Styrkt med en DNS-post
       *[namespace] Styrkt med en namnrymd
    }

developer-verification-gives = Vad det ger

developer-verification-would-give = Vad det skulle ge

developer-verification-namespaces = Namnrymder

developer-verification-proven-on = Styrkt { $date }

developer-verification-proven = Styrkt

developer-release-why-review = Varför utgåvan behövde granskas

developer-release-reason = { $check }: { $summary }

developer-release-reviewed = Granskad: { $decision }

developer-release-waiting = Väntar på granskare

developer-release-on = På { $channel }

developer-release-published-approved = Publicerad { $date }, godkänd av { $by }

developer-release-offer-other = Erbjud på en annan kanal…

developer-release-built = Byggd med GitHub Actions

developer-release-by-hand = Uppladdad manuellt

developer-release-commit = Vid { $commit }

developer-release-see-build = Visa bygget

developer-release-inside-luft = Kör inuti { -luft }

developer-release-ask = Fråga

developer-release-inside-luft-approval = Kör { $version } inuti { -luft }

developer-release-rollout = Stegvis utrullning

developer-release-notes = Versionsinformation

developer-release-files = Filer

developer-release-file = { $platform } · { $size }

developer-release-file-part = { $part } för { $platform } · { $size }

developer-checks-title = Kontroller

developer-checks-details = Detaljer

developer-checks-more-passed =
    { $count ->
        [one] Ytterligare { $count } kontroll godkänd
       *[other] Ytterligare { $count } kontroller godkända
    }

developer-checks-all-passed =
    { $count ->
        [one] Kontrollen godkändes ({ $count })
       *[other] Alla { $count } kontroller godkändes
    }

developer-checks-of = Kontroller av { $version }

developer-fix-namespace = Styrk namnrymden som appens ID tillhör och publicera sedan igen.

developer-fix-version = Publicera en utgåva med högre versionsnummer än den senaste.

developer-fix-platforms = Ge varje fil ett namn som anger systemet, till exempel …-linux-x86_64.AppImage.

developer-fix-files = Publicera igen från samma arbetsflöde.

developer-fix-attestation = Ge publiceringsjobbet behörigheten attestations: write och publicera från arbetsflödet du anslöt.

developer-fix-listing = Fyll i det som saknas i presentationen och publicera sedan igen.

developer-fix-permissions = Om appen verkligen behöver mer åtkomst, förklara varför i versionsinformationen. Användarna får frågan innan de uppdaterar.

developer-fix-impersonation = En person kontrollerar detta under granskningen. Om namnet är ditt behöver du inte göra något.

developer-fix-licence = Lägg till en LICENSE-fil med en öppen licens eller ange licensen i presentationen.

developer-rollout-resume = Återuppta

developer-rollout-pause = Pausa

developer-rollout-resumed = Den stegvisa utrullningen har återupptagits

developer-rollout-set = Ange procentandel…

developer-rollout-everyone-button = Släpp till alla

developer-rollout-progress = Stegvis utrullning

developer-rollout-roll-back-to = Återgå till { $version }

developer-rollout-stops = Stoppar { $version } för alla

developer-rollout-roll-back = Återgå

developer-rollout-reaches = { $version } når { $percent } av användarna

developer-rollout-everyone-title = Släppa { $version } till alla?

developer-rollout-everyone-description = Alla får den nästa gång deras system söker efter uppdateringar.

developer-rollout-out = { $version } är tillgänglig för alla

developer-rollout-dialog-title = Ange stegvis utrullning

developer-rollout-dialog-description = Andelen fortsätter sedan att öka ett steg per dag om du inte pausar utrullningen.

developer-rollout-percentage = Andel användare

developer-rollout-set-to = Ange { $percent }

developer-promote-title = Erbjud { $version } på en annan kanal

developer-promote-channel = Kanal

developer-promote-offer = Erbjud

developer-promote-done = { $version } finns nu även på { $channel }
