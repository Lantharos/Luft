

-schelf = Schelf

-luft = Luft

core-list-separator = { ", " }

core-list-and = { $rest } och { $last }

core-access-wallpaper = Rita över bakgrundsbilden

core-access-wallpaper-needs = rita över bakgrundsbilden

core-access-quick-settings = Lägg till rutor i snabbinställningarna

core-access-quick-settings-needs = lägga till rutor i snabbinställningarna

core-access-taskbar = Lägg till knappar i aktivitetsfältet

core-access-taskbar-needs = lägga till knappar i aktivitetsfältet

core-access-search = Lägg till sökresultat

core-access-search-needs = lägga till sökresultat

core-access-notifications = Skicka notiser

core-access-notifications-needs = skicka notiser

core-access-weather = Se vädret där du är

core-access-weather-needs = se vädret där du är

core-access-location = Se ungefär var du är

core-access-location-needs = se ungefär var du är

core-access-media = Se och styra det som spelas upp

core-access-media-needs = se och styra det som spelas upp

core-access-popups = Visa paneler och små fönster

core-access-popups-needs = visa paneler och små fönster

core-access-typing = Skriva i andra appar

core-access-typing-needs = skriva i andra appar

core-access-sounds = Spela upp ljud

core-access-sounds-needs = spela upp ljud

core-access-audio-levels = Följa takten i det som spelas upp

core-access-audio-levels-needs = följa takten i det som spelas upp

core-access-calls = Veta när du deltar i ett samtal

core-access-calls-needs = veta när du deltar i ett samtal

core-access-locked-sounds = Fortsätta spela ljud när skärmen är låst

core-access-locked-sounds-needs = fortsätta spela ljud när skärmen är låst

core-access-input-sounds = Spela ett ljud när du skriver och klickar, utan att appen ser vilka tangenter du använder

core-access-input-sounds-needs = spela ett ljud när du skriver och klickar, utan att appen ser vilka tangenter du använder

core-access-do-not-disturb = Pausa notiser en stund

core-access-do-not-disturb-needs = pausa notiser en stund

core-access-screen-effects = Rita över och ändra utseendet på dina fönster och hela skärmen

core-access-screen-effects-needs = rita över och ändra utseendet på dina fönster och hela skärmen

core-access-clipboard = Kopiera till urklipp

core-access-clipboard-needs = kopiera till urklipp

core-access-file-actions = Lägga till alternativ i menyn för filer och mappar i Rover

core-access-file-actions-needs = lägga till alternativ i menyn för filer och mappar i Rover

core-access-calendar = Se dina kalendrar och lägga till en egen

core-access-calendar-needs = se dina kalendrar och lägga till en egen

core-access-listen-needs = ta emot anslutningar från enheter i ditt nätverk

core-file-no-app = Den här filen anger ingen app.

core-file-no-source = Den här filen anger ingen källa.

core-file-damaged-flatpak = Den här Flatpak-filen är skadad eller innehåller ingen Flatpak-app.

core-file-runtime = Den här Flatpak-filen innehåller en körmiljö, inte en app. Appar som behöver den installerar den själva.

core-file-damaged-package = Den här paketfilen är skadad eller inte avsedd för den här datorn.

core-file-unknown = { -schelf } kan inte installera den här typen av fil.

core-file-not-app = Den här mappen innehåller ingen app.

core-bundle-no-flathub = { $error }. Det gick inte att lägga till Flathub, som skulle tillhandahålla körmiljön: { $reason }

core-store-no-access = schelf.store ger dig inte längre åtkomst.

core-store-signed-out = Din inloggning på schelf.store har avslutats.

core-store-access-lost = Du har inte längre åtkomst till den här versionen av { $name }.

core-store-no-copy = { -schelf } har ingen kopia av { $document } från schelf.store.

core-store-older = schelf.store skickade en äldre kopia av sin lista än den som { -schelf } har.

core-store-other-listing = schelf.store skickade en annan apps listning.

core-store-extension-needs-luft = { $name } är ett tillägg till { -luft } och behöver därför { -luft }.

core-store-needs-luft = { $name } behöver { -luft } { $version } eller senare.

core-store-unavailable = { $name } är inte tillgänglig för den här datorn.

core-store-needs-review = { $name } kan installeras när schelf.store har godkänt att det körs inuti { -luft }. Det behöver kunna { $needs }.

core-store-no-file = { $name } levererades utan en fil för den här datorn.

core-store-needs-sabine = Sabine-appar behöver Sabine från github.com/Lantharos/Sabine.

core-store-app-needs-sabine = { $name } behöver Sabine från github.com/Lantharos/Sabine.

core-store-pulled = schelf.store drog tillbaka { $name }: { $reason }

core-store-changed = { $name } har ändrats sedan du tittade på det. Kontrollera det igen innan du installerar.

core-channel-unknown = { -schelf } erbjuder inte kanalen { $channel }.

core-download-changed = Hämtningen stämde inte med det som schelf.store publicerade, så den installerades inte.

core-download-not-published = { $path } är inte filen som schelf.store publicerade.

core-not-installed = Det är inte längre installerat.

core-full-access-kinds = Fullständig åtkomst gäller för Flatpak-appar och AppImages.

core-tool-comes-with-luft = { -luft } levereras med schelf och uppdaterar det tillsammans med systemet.

core-tool-gone = schelf.store har det inte längre.

core-tool-no-version = Det finns ingen version av det för den här datorn.

core-tool-taken = { $path } finns redan och { -schelf } placerade det inte där.

core-tool-no-channel = { $tool } har ingen version i kanalen { $channel } för den här datorn.

core-tool-pulled = schelf.store drog tillbaka { $tool } { $version }: { $reason }

core-tool-several-programs = Hämtningen innehåller fler än ett program, så den installerades inte.

core-tool-no-program = Hämtningen innehåller inget program, så den installerades inte.

core-tool-unknown-kind = { -schelf } kan inte installera ett verktyg som levereras som { $kind } här.

core-tool-by = Av { $publisher }

core-updates-check-failed =
    { $source ->
        [flathub] Det gick inte att söka efter uppdateringar av dina Flathub-appar. { $reason }
        [system] Det gick inte att söka efter uppdateringar av dina systempaket. { $reason }
        [ubuntu] Det gick inte att söka efter uppdateringar av dina Ubuntu-appar. { $reason }
        [store] Det gick inte att söka efter uppdateringar av dina appar från schelf.store. { $reason }
       *[store-tools] Det gick inte att söka efter uppdateringar av dina verktyg från schelf.store. { $reason }
    }

core-updates-check-failed-named = Det gick inte att kontrollera { $names }. { $reason }

core-fedora-unreachable = Det går inte att nå Fedoras programkällor just nu.

core-managed-downloaded = Din organisation tillåter bara att apparna som levereras med datorn körs.
