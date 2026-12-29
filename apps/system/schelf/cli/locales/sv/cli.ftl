cli-usage = Användning: { $usage }
cli-help-commands = Kommandon:
cli-help-options = Alternativ:
cli-help-install = Installera appar, verktyg eller en fil
cli-help-remove = Ta bort något du installerat
cli-help-search = Sök efter appar och verktyg överallt
cli-help-update = Uppdatera appar, AppImages och verktyg
cli-help-list = Visa det du installerat
cli-help-info = Visa detaljer
cli-help-trust = Ge Flatpak-appar fullständig åtkomst
cli-help-untrust = Lägg tillbaka dem i sin sandlåda
cli-help-give = Låt en app använda en disk eller mapp
cli-help-take = Ta tillbaka åtkomsten till en disk eller mapp
cli-help-repo = Hantera programkällor för systempaket
cli-help-option-only = Använd bara den här källan
cli-help-option-read-only = Ge endast läsåtkomst till en disk eller mapp

-schelf = Schelf

-luft = Luft

cli-help-about =
    { -schelf } installerar appar, kommandoradsverktyg och systempaket och
    publicerar dina egna på schelf.store.

cli-help-option-yes = Fortsätt utan att fråga

cli-help-option-help = Visa hjälp, även för ett kommando

cli-help-option-version = Visa versionen

cli-help-publishing = Publicera på schelf.store:

cli-help-publishing-options =
    Publiceringskommandon tar även --json för att skriva resultatet som JSON
    och --api ORIGIN för att ansluta till en annan butik.

cli-help-exits =
    Avslutskoden är 0 vid slutförande, 1 vid fel, 2 vid felaktig användning,
    3 om något saknas eller du inte är inloggad, 4 i väntan på en person,
    5 vid nekad eller utgången begäran och 130 vid stopp. { -luft } uppdateras
    i Inställningar under Uppdateringar.

cli-usage-install =
    Installerar appar, tillägg och kommandoradsverktyg från schelf.store,
    även verktyg via deras adress, som alice/notes, appar från Flathub,
    paket från Fedora och dina programkällor eller en .rpm-, .AppImage-,
    { "." }flatpakref- eller { "." }flatpakrepo-fil. Schelf söker först på schelf.store, sedan på Flathub och därefter hos Fedora.
    Om flera alternativ återstår, som en app och ett verktyg med samma namn
    på schelf.store, frågar { -schelf }. För appar från schelf.store visas först vad de kan använda och för
    verktyg vem som publicerar dem.
    Du kan skriva add i stället för install.

    Paket från Fedora installeras i systemet för alla på datorn och uppdateras
    automatiskt. Kommandoradsverktyg installeras utan lösenord. Verktyg som
    tillför en tjänst, drivrutin eller något annat som ändrar systemet, som
    Tailscale, Docker eller libvirt, kräver ett administratörslösenord.
    dnf install installerar bara från Fedora och dina programkällor, även flera
    paket samtidigt, och tolkar ett kommandonamn som dess paketnamn.

cli-usage-remove =
    Tar bort appar, tillägg och AppImages som du installerat samt systempaket
    med allt de lade till.

cli-usage-search =
    Söker efter appar och tillägg på schelf.store, appar på Flathub, paket
    från Fedora och dina programkällor samt bland dina AppImages.

cli-usage-update =
    Uppdaterar appar, AppImages, verktyg och systempaket. { -luft } uppdateras
    i Inställningar under Uppdateringar.

cli-usage-list = Visar det du installerat, grupperat efter ursprung, samt systempaketen.

cli-usage-info =
    Visar detaljer om en app, ett verktyg eller ett paket från alla källor
    som har det.

cli-usage-trust =
    Ger Flatpak-appar fullständig åtkomst. De kan se och ändra alla dina
    filer, läsa urklipp i bakgrunden, styra andra appars fönster och fungera
    som systeminstallerade appar. Gör detta bara för appar du litar på.
    Ett administratörslösenord krävs och ändringen gäller nästa gång
    appen öppnas.

cli-usage-untrust = Tar tillbaka fullständig åtkomst och lägger tillbaka apparna i sin sandlåda.

cli-usage-give =
    Låter en Flatpak-app eller AppImage använda en disk eller mapp från nästa
    gång den öppnas, utan fullständig åtkomst. Ange disken som { -schelf }
    visar den, till exempel Games, eller med dess monteringsplats. Åtkomsten
    följer själva disken, så en annan disk med samma namn får den inte.
    Utan disk eller mapp visas appens åtkomst och vilka diskar du kan ge den.

cli-usage-take = Återkallar en apps åtkomst till en disk eller mapp från nästa gång appen öppnas.

cli-usage-repo =
    Lägger till en programkälla för systempaket, till exempel en leverantörs
    RPM-arkiv. Ange adressen till dess .repo-fil, ett COPR-projekt som
    copr:owner/project eller en källa som { -schelf } känner till: 1password,
    docker, google-chrome eller vscode. { -schelf } visar nyckeln som paketen
    signerats med och frågar innan källan läggs till. Paketen installeras sedan
    i systemet och uppdateras automatiskt. Om du tar bort en källa tas även
    dess paket bort.

cli-usage-unknown-command = Det finns inget kommando som heter { $command }.

cli-usage-see-help = Kör { $program } --help för att se vad det kan göra.

cli-usage-no-command = Inget kommando angivet.

cli-usage-unknown-option = { $command } känner inte igen { $option }.

cli-usage-one-source = Välj en källa i taget.

cli-usage-needs-name = { $command } behöver ett namn.

cli-usage-take-needs-place = take behöver en app och den disk eller mapp som åtkomsten ska tas tillbaka från.

cli-usage-list-takes-no-names = list tar inga namn.

cli-usage-no-sudo = { -schelf } körs i ditt eget konto, så kör det utan sudo.

cli-open-failed = Det gick inte att öppna { -schelf }: { $error }

cli-needs-luft-system = Systempaket kräver { -luft }, som den här datorn inte kör.

cli-needs-luft-sources = Programkällor för systempaket kräver { -luft }, som den här datorn inte kör.

cli-needs-luft-full-access = Fullständig åtkomst för Flatpak-appar och AppImages kräver { -luft }, som den här datorn inte kör.

cli-needs-luft-places = Åtkomst till diskar och mappar för Flatpak-appar och AppImages kräver { -luft }, som den här datorn inte kör.

cli-catalog-needs-flatpak = Appar från Flathub kräver Flatpak, som inte är installerat här.

cli-appimage-no-catalog = AppImages har ingen katalog att söka i. Installera från filen, till exempel ./App.AppImage.

cli-confirm-needs-yes = { $question } Lägg till --yes för att fortsätta utan att få frågan.

cli-prompt-yes-or-no = Svara y eller n.

cli-prompt-which = Vilken? [1-{ $count }]

cli-prompt-number = Svara med ett tal från 1 till { $count }.

cli-pick-several = { $name } finns på flera ställen:

cli-list-separator = { ", " }

cli-list-and = { $rest } och { $last }

cli-list-or = { $rest } eller { $last }

cli-origin-deb = en .deb-fil

cli-origin-system = Systempaket

cli-origin-folder = en mapp

cli-catalog-system = dina programkällor

cli-heading-appimages = AppImages

cli-heading-debs = Appar från .deb-filer

cli-heading-folders = Appar från mappar

cli-heading-system = Systempaket

cli-heading-store = { -schelf }

cli-candidate =
    { $name }, { $kind ->
        [desktop] en skrivbordsapp
        [command] ett kommandoradsverktyg
        [system] ett systempaket
       *[extension] ett tillägg till { -luft }
    } från { $source }

cli-candidate-with-id =
    { $name } ({ $id }), { $kind ->
        [desktop] en skrivbordsapp
        [command] ett kommandoradsverktyg
        [system] ett systempaket
       *[extension] ett tillägg till { -luft }
    } från { $source }

cli-installed-system = { $name }, ett systempaket

cli-installed-from = { $name }, från { $source }

cli-installed-from-with-id = { $name } ({ $id }), från { $source }

cli-tool-by = Av { $publisher }

cli-looking-for = Söker efter { $name }

cli-not-installed = { $name } är inte installerad.

cli-install-nothing-called = Det finns inget som heter { $name } på { $places }.

cli-install-close-matches = Liknande träffar:

cli-install-name-by-id = Ange önskat alternativ med dess ID eller adress, till exempel { $example }.

cli-install-pick-source = Välj en källa med --store eller --flathub, eller installera paketet från Fedora med dnf install.

cli-install-already = { $name } är redan installerad.

cli-install-already-from = { $name } är redan installerad från { $source }.

cli-install-own-source = { $name } får uppdateringar från en egen programkälla:

cli-install-look-failed = Det gick inte att söka efter { $name }. { $error }

cli-install-comes-with-luft = { $name } medföljer { -luft }.

cli-install-run-as = Kör det som { $command }.

cli-install-commands = Dess kommandon är { $commands }.

cli-install-commands-and-more = Dess kommandon är { $commands } och ytterligare { $count }.

cli-install-open-or-run = Öppna det från Start eller kör { $command }.

cli-install-open = Öppna det från Start.

cli-install-system-file-updates = Det ingår nu i systemet och uppdateras med { -luft }.

cli-install-system-file = Det ingår nu i systemet. Det får inga egna uppdateringar, så ta bort det och installera en nyare fil när en sådan blir tillgänglig.

cli-install-confirm = Installera { $names }?

cli-file-missing = Det finns ingen fil på { $path }.

cli-file-needs-flatpak = Flatpak-filer kräver Flatpak, som inte är installerat här.

cli-file-needs-luft = Paketfiler installeras via { -luft }, som den här datorn inte kör. Använd datorns egen pakethanterare för dem.

cli-file-deb-on-flathub = { $name } finns också på Flathub, där appen körs i en sandlåda och håller sig uppdaterad. { $command } installerar den versionen i stället.

cli-file-appimage-unsandboxed = { $name } begär att få köras utanför sin sandlåda: { $reason } Appen installeras i sin sandlåda och schelf trust ger den fullständig åtkomst om du litar på den.

cli-file-source-unusable = Den innehåller en programkälla som { -luft } inte kan använda och installeras därför separat utan uppdateringar. { $error }

cli-file-program = { $name } är ett fristående program, så inget behöver installeras. Kör det där det finns.

cli-file-program-elsewhere = { $name } är byggt för en annan typ av processor och kan därför inte köras här.

cli-file-program-blocked = Din organisation tillåter bara att den här datorns egna program körs.

cli-tool-verified = { $name } publiceras av { $publisher }, en verifierad utgivare. Verktyget körs med alla dina behörigheter.

cli-tool-unverified = { $name } publiceras av { $publisher }, en utgivare som schelf.store inte har verifierat. Verktyget körs med alla dina behörigheter, så installera det bara om du litar på utgivaren.

cli-store-extension-inside-luft = schelf.store har godkänt att { $name } körs i { -luft }. Tillägget kan:

cli-store-extension-sandboxed = { $name } körs i en sandlåda. Appen kan:

cli-store-no-sandbox = Den här datorn saknar sandlåda för appar från schelf.store, så { $name } körs med alla dina behörigheter.

cli-store-can-use = { $name } kan använda:

cli-store-unsandboxed = { $name } körs utanför en sandlåda med alla dina behörigheter.

cli-store-unsandboxed-because = { $name } körs utanför en sandlåda med alla dina behörigheter. Appen anger följande: { $reason }

cli-store-asks-unsandboxed = { $name } begär att få köras utanför en sandlåda med alla dina behörigheter.

cli-store-asks-unsandboxed-because = { $name } begär att få köras utanför en sandlåda med alla dina behörigheter. Appen anger följande: { $reason }

cli-store-installs-sandboxed = Appen installeras i sin sandlåda. schelf trust ger den fullständig åtkomst om du litar på den.

cli-store-confirm-full-access = Ge appen fullständig åtkomst?

cli-store-no-channel-version = { $name } har ingen version i kanalen { $channel } för den här datorn.

cli-access-internet = Internet

cli-access-folder-home = din hemkatalog

cli-access-folder-desktop = Skrivbord

cli-access-folder-documents = Dokument

cli-access-folder-downloads = Hämtade filer

cli-access-folder-music = Musik

cli-access-folder-pictures = Bilder

cli-access-folder-videos = Videor

cli-access-files = Dina filer i { $folders }

cli-access-files-read-only = Dina filer i { $folders }, med läsbehörighet men utan ändringsbehörighet

cli-access-usb = USB-enheter

cli-access-serial = Enheter på en seriell port

cli-access-devices = Alla enheter du ansluter

cli-access-other-apps = Andra appar: { $apps }

cli-access-nothing = Ingenting utöver de egna filerna

cli-access-connect = Ansluter till { $hosts }

cli-access-listen =
    { $count ->
        [one] Ta emot anslutningar från enheter i ditt nätverk på port { $ports }
       *[other] Ta emot anslutningar från enheter i ditt nätverk på portarna { $ports }
    }

cli-access-helper = Kör ett eget program

cli-access-basics = Ingen åtkomst utöver den grundläggande

cli-remove-pick-source = Välj med --flathub eller --appimage, eller ta bort systempaketet med dnf remove.

cli-remove-confirm = Ta bort { $names }?

cli-remove-confirm-places = Ta bort { $names }? Om du installerar appen senare måste du ge åtkomst till diskar och mappar igen.

cli-remove-confirm-system =
    { $count ->
        [one] Ta bort { $names }? Det som paketet lade till i /etc och /var tas också bort.
       *[other] Ta bort { $names }? Det som paketen lade till i /etc och /var tas också bort.
    }

cli-list-for-everyone = för alla

cli-list-from = från { $source }

cli-list-runs = kör { $services }

cli-list-being-set-up = håller på att konfigureras

cli-list-no-appimages = Inga AppImages är installerade.

cli-list-no-system-packages = Det finns inga systempaket.

cli-list-nothing-from = Ingenting från { $source } är installerat.

cli-list-nothing = Ingenting är installerat ännu.

cli-search-searching = Söker efter { $query }

cli-search-failed = Det går inte att söka på { $source } just nu. { $error }

cli-search-nothing = Inga träffar för { $query } någonstans.

cli-search-nothing-on = Inga träffar för { $query } på { $source }.

cli-search-installed = installerad

cli-search-more =
    { $count ->
        [one] Ytterligare { $count } träff. Visa alla med { $command }.
       *[other] Ytterligare { $count } träffar. Visa alla med { $command }.
    }

cli-info-source = Källa

cli-info-id = ID

cli-info-version = Version

cli-info-installed = Installerad

cli-info-yes = ja

cli-info-no = nej

cli-info-download = Hämtning

cli-info-size = Storlek

cli-info-license = Licens

cli-info-developer = Utvecklare

cli-info-website = Webbplats

cli-info-commands = Kommandon

cli-info-file = Fil

cli-info-updates = Uppdateringar

cli-info-updates-automatic = automatiska

cli-info-updates-none = inga erbjuds

cli-info-channel = Kanal

cli-info-built = Byggd

cli-info-runs = Körs

cli-info-can-use = Kan använda

cli-info-address = Adress

cli-info-publisher = Utgivare

cli-info-source-code = Källkod

cli-info-runs-with = Körs med

cli-info-source-flathub =
    Flathub, { $kind ->
        [desktop] skrivbordsapp
        [command] kommandoradsverktyg
        [system] systempaket
       *[extension] tillägg till { -luft }
    }

cli-info-source-fedora =
    Fedora, { $kind ->
        [desktop] en skrivbordsapp
        [command] ett kommandoradsverktyg
        [system] ett systempaket
       *[extension] ett tillägg till { -luft }
    } i systemet för alla

cli-info-source-store =
    schelf.store, { $kind ->
        [desktop] skrivbordsapp
        [command] kommandoradsverktyg
        [system] systempaket
       *[extension] tillägg till { -luft }
    }

cli-info-source-system = Systempaket, från { $source }

cli-info-gone = Det är inte längre tillgängligt.

cli-info-gone-from-store = Det finns inte längre på schelf.store.

cli-info-access-everything = Allt du kan göra, utanför en sandlåda

cli-info-runs-after-review = Inte ännu. Det behöver kunna { $needs }. Det kan köras i { -luft } först när schelf.store har godkänt det.

cli-info-runs-inside-luft = Inuti { -luft }, godkänt av schelf.store

cli-info-runs-sandboxed = I en sandlåda

cli-info-built-from = med GitHub Actions, från { $repository } vid { $commit }

cli-info-built-on-actions = med GitHub Actions

cli-info-built-by-developer = uppladdad av utvecklaren

cli-info-publisher-verified = { $publisher }, verifierad

cli-info-publisher-unverified = { $publisher }, inte verifierad av schelf.store

cli-info-runs-with-everything = Allt du kan göra

cli-info-look-failed = Det gick inte att söka i { $source }. { $error }

cli-info-nothing-called = Det finns inget som heter { $name }.

cli-info-details-failed = Det gick inte att hämta detaljer om { $name }. { $error }

cli-update-checking = Söker efter uppdateringar

cli-update-up-to-date = { $name } är uppdaterad.

cli-update-all-up-to-date = Allt är uppdaterat.

cli-update-heading =
    { $count ->
        [one] { $count } uppdatering
       *[other] { $count } uppdateringar
    }

cli-update-heading-with-runtimes =
    { $count ->
        [one] { $count } uppdatering
       *[other] { $count } uppdateringar
    }, och { $runtimes ->
        [one] { $runtimes } körmiljö
       *[other] { $runtimes } körmiljöer
    } som apparna körs på

cli-update-waits-inside-luft = { $name } har godkänts för körning inuti { -luft } och väntar därför tills du granskar appen i { -schelf }.

cli-update-waits-more-access = { $name } begär mer åtkomst än du godkänt och väntar därför tills du granskar appen i { -schelf }.

cli-update-flatpaks =
    { $count ->
        [one] { $count } Flatpak-app
       *[other] { $count } Flatpak-appar
    }

cli-update-flatpaks-and-runtimes = { $count } Flatpak-appar och körmiljöer

cli-update-flatpaks-for-everyone =
    { $count ->
        [one] { $count } Flatpak-app för alla
       *[other] { $count } Flatpak-appar för alla
    }

cli-update-flatpaks-and-runtimes-for-everyone = { $count } Flatpak-appar och körmiljöer för alla

cli-update-system =
    { $count ->
        [one] { $count } systempaket
       *[other] { $count } systempaket
    }

cli-update-debs =
    { $count ->
        [one] { $count } app från .deb-filer
       *[other] { $count } appar från .deb-filer
    }

cli-system-comes-from = { $command } kommer från { $package }.

cli-system-already = { $name } är redan ett systempaket.

cli-system-left-out = { $name } finns på din lista men är inte installerat ännu. { $reason }

cli-system-from-fedora = Fedora till systemet

cli-system-from-fedora-and-sources = Fedora och dina programkällor till systemet

cli-system-installed-note =
    { $count ->
        [one] Det uppdateras automatiskt och dess tjänster startar med datorn.
       *[other] De uppdateras automatiskt och deras tjänster startar med datorn.
    }

cli-trust-not-sandboxed = { $name } körs inte i en sandlåda och har därför redan fullständig åtkomst.

cli-trust-name-by-id = Ange i stället appens ID.

cli-trust-abilities = Med fullständig åtkomst kan { $name }:

cli-trust-ability-files = läsa, ändra och radera alla dina filer

cli-trust-ability-devices = använda alla enheter, till exempel USB-enheter, kameror och spelkontroller

cli-trust-ability-clipboard = läsa det du kopierar, även i bakgrunden

cli-trust-ability-keyring = läsa lösenorden och nycklarna i din nyckelring, även andra appars

cli-trust-ability-programs = starta valfritt program med dina behörigheter utanför en sandlåda

cli-trust-warning = Ge bara fullständig åtkomst till appar du litar på. Ändringen gäller nästa gång appen öppnas.

cli-trust-give-instead = Låt appen använda bara en disk eller mapp med kommandot { $command }

cli-trust-confirm = Ge { $name } fullständig åtkomst?

cli-trust-already = { $name } har redan fullständig åtkomst.

cli-trust-not-trusted = { $name } har inte fullständig åtkomst.

cli-trust-given = { $name } får fullständig åtkomst nästa gång appen öppnas.

cli-trust-taken = { $name } återgår till sin sandlåda nästa gång appen öppnas.

cli-trust-only-sandboxed = Bara Flatpak-appar och AppImages körs i en sandlåda.

cli-places-unnamed-drive = disken på { $size }

cli-places-can-change = kan läsa och ändra den

cli-places-can-read = kan läsa den

cli-places-only-sandbox = { $name } har bara tillgång till sin sandlåda.

cli-places-drives-to-give = Diskar du kan ge åtkomst till:

cli-places-nothing-called = Det finns ingen disk eller mapp som heter { $name }.

cli-places-unplugged = { $drive } är inte ansluten. Anslut den för att ge { $name } åtkomst till den.

cli-places-given = { $name } kan använda { $place } nästa gång appen öppnas.

cli-places-given-read-only = { $name } kan läsa { $place } nästa gång appen öppnas.

cli-places-taken = { $name } kan inte längre använda { $place } från nästa gång appen öppnas.

cli-places-one-at-a-time = Ange en disk eller mapp i taget.

cli-repo-signed-with = Paketen är signerade med:

cli-repo-warning = Paketen blir en del av systemet med fullständig åtkomst till datorn och uppdateras med { -luft }. Lägg bara till källor du litar på.

cli-repo-confirm = Lägg till { $name }?

cli-repo-fetching = Hämtar { $source }

cli-repo-already = { $name } är redan en programkälla.

cli-repo-added = { $name } har lagts till. Installera dess paket med { $command }.

cli-repo-nothing-called = Det finns ingen programkälla som heter { $name }.

cli-repo-remove-confirm = Om du tar bort { $name } tas även { $packages } bort från systemet. Fortsätta?

cli-repo-none = Inga programkällor har lagts till. Lägg till en med { $command }.

cli-row-waiting =
    { $verb ->
        [add] Väntar på att lägga till { $name }
        [remove] Väntar på att ta bort { $name }
        [update] Väntar på att uppdatera { $name }
       *[install] Väntar på att installera { $name }
    }

cli-row-queued =
    { $verb ->
        [add] Väntar på att { -schelf } lägger till { $name }
        [remove] Väntar på att { -schelf } tar bort { $name }
        [update] Väntar på att { -schelf } uppdaterar { $name }
       *[install] Väntar på att { -schelf } installerar { $name }
    }

cli-row-waiting-for-other =
    { $verb ->
        [add] Väntar med att lägga till { $name } tills en annan programändring är klar
        [remove] Väntar med att ta bort { $name } tills en annan programändring är klar
        [update] Väntar med att uppdatera { $name } tills en annan programändring är klar
       *[install] Väntar med att installera { $name } tills en annan programändring är klar
    }

cli-row-preparing = Förbereder { $name }

cli-row-downloading = Hämtar { $name }

cli-row-downloading-size = Hämtar { $name }, { $size }

cli-row-working =
    { $verb ->
        [add] Lägger till { $name }
        [remove] Tar bort { $name }
        [update] Uppdaterar { $name }
       *[install] Installerar { $name }
    }

cli-row-removing = Tar bort { $name }

cli-row-finishing = Slutför { $name }

cli-row-speed = { $speed }/s

cli-row-percent = { $percent }%

cli-row-done =
    { $verb ->
        [add] <done>La till</done> <b>{ $name }</b>
        [remove] <done>Tog bort</done> <b>{ $name }</b>
        [update] <done>Uppdaterade</done> <b>{ $name }</b>
       *[install] <done>Installerade</done> <b>{ $name }</b>
    }

cli-row-done-from =
    { $verb ->
        [add] <done>La till</done> <b>{ $name }</b> från { $source }
        [remove] <done>Tog bort</done> <b>{ $name }</b> från { $source }
        [update] <done>Uppdaterade</done> <b>{ $name }</b> från { $source }
       *[install] <done>Installerade</done> <b>{ $name }</b> från { $source }
    }

cli-row-failed =
    { $verb ->
        [add] <failed>Kunde inte lägga till</failed> <b>{ $name }</b>: { $error }
        [remove] <failed>Kunde inte ta bort</failed> <b>{ $name }</b>: { $error }
        [update] <failed>Kunde inte uppdatera</failed> <b>{ $name }</b>: { $error }
       *[install] <failed>Kunde inte installera</failed> <b>{ $name }</b>: { $error }
    }

cli-row-stopped =
    { $verb ->
        [add] Tillägget av { $name } avbröts.
        [remove] Borttagningen av { $name } avbröts.
        [update] Uppdateringen av { $name } avbröts.
       *[install] Installationen av { $name } avbröts.
    }

cli-board-more =
    { $count ->
        [one] Och ytterligare { $count }
       *[other] Och ytterligare { $count }
    }

cli-board-starting =
    { $verb ->
        [add] Lägger till { $names }
        [remove] Tar bort { $names }
        [update] Uppdaterar { $names }
       *[install] Installerar { $names }
    }

cli-perform-in-app = { -schelf } är öppet och utför och visar därför åtgärden där.

cli-perform-app-closed = { -schelf } stängdes innan åtgärden slutfördes.

cli-summary-all =
    { $verb ->
        [add] <done>La till</done> alla { $count }.
        [remove] <done>Tog bort</done> alla { $count }.
        [update] <done>Uppdaterade</done> alla { $count }.
       *[install] <done>Installerade</done> alla { $count }.
    }

cli-summary-done =
    { $verb ->
        [add] La till { $names }.
        [remove] Tog bort { $names }.
        [update] Uppdaterade { $names }.
       *[install] Installerade { $names }.
    }

cli-summary-failed =
    { $verb ->
        [add] <failed>Kunde inte lägga till</failed> { $names }.
        [remove] <failed>Kunde inte ta bort</failed> { $names }.
        [update] <failed>Kunde inte uppdatera</failed> { $names }.
       *[install] <failed>Kunde inte installera</failed> { $names }.
    }

cli-summary-stopped =
    { $verb ->
        [add] Åtgärden avbröts innan { $names } lades till.
        [remove] Åtgärden avbröts innan { $names } togs bort.
        [update] Åtgärden avbröts innan { $names } uppdaterades.
       *[install] Åtgärden avbröts innan { $names } installerades.
    }

cli-size-bytes =
    { $count ->
        [one] { $count } byte
       *[other] { $count } byte
    }

cli-size-kb = { $amount } kB

cli-size-mb = { $amount } MB

cli-size-gb = { $amount } GB

cli-size-tb = { $amount } TB

cli-manager-not-dnf = Luft bygger på Fedora och använder därför dnf i stället för { $manager }.

cli-manager-read-only = Systemet är skrivskyddat, så programvara hämtas via Schelf i stället:

cli-manager-schelf = { $command } installerar appar från Flathub och verktyg från Fedora,

cli-manager-dnf = { $command } lägger till valfritt paket från Fedora i systemet, till exempel Tailscale.

cli-manager-updates = Luft uppdateras automatiskt. Uppdateringar finns i Inställningar under Uppdateringar.

cli-manager-updates-schelf = Appar, AppImages och systempaket uppdateras med { $command }.

cli-manager-install = Luft installerar detta med Schelf. Installera { $names }?

cli-manager-remove = Luft tar bort detta med Schelf. Ta bort { $names }?

cli-manager-search = Luft söker efter programvara med Schelf. Söka efter { $names }?

cli-manager-sources = Luft lägger till programkällor för systempaket med Schelf.
