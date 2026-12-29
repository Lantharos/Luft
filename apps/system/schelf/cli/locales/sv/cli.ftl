-schelf = Schelf
-luft = Luft
cli-help-about =
    { -schelf } installerar appar, kommandoradsverktyg och systempaket och
    publicerar dina egna på schelf.store.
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
