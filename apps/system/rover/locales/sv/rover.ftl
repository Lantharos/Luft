

rover-cancel = Avbryt

rover-close = Stäng

rover-open = Öppna

rover-ok = OK

rover-dismiss = Stäng

rover-new-folder = Ny mapp

rover-new-file = Ny fil

rover-free-up-space = Frigör utrymme

rover-empty-trash = Töm papperskorgen

rover-history-undo = Ångra

rover-history-redo = Gör om

rover-cloud-mark-online = Endast online, hämtas när filen öppnas

rover-cloud-mark-local = På den här enheten

rover-cloud-mark-syncing = Synkroniserar

rover-cloud-freeing = Skickar ändringar till molnet innan utrymme frigörs

rover-cloud-freed-one = { $name } finns nu bara online

rover-cloud-freed = Utrymme frigjort

rover-cloud-link-copied = Delningslänken kopierades

rover-cloud-sign-in-again = Logga in igen i Inställningar

rover-cloud-offline = Offline

rover-cloud-offline-kept = Offline, visar det som finns på den här enheten

rover-cloud-connecting = Ansluter

rover-cloud-not-connected = Inte ansluten

rover-document-open =
    { $kind ->
        [document] Öppna i Docs
        [spreadsheet] Öppna i Sheets
        [presentation] Öppna i Slides
        [drawing] Öppna i Drawings
        [form] Öppna i Forms
       *[other] Öppna i webbläsaren
    }

rover-document-save-as = Hämta som

rover-document-format =
    { $format ->
        [office]
            { $kind ->
                [spreadsheet] Excel (.xlsx)
                [presentation] PowerPoint (.pptx)
               *[document] Word (.docx)
            }
        [openDocument]
            { $kind ->
                [spreadsheet] OpenDocument (.ods)
                [presentation] OpenDocument (.odp)
               *[document] OpenDocument (.odt)
            }
        [csv] CSV, första bladet
        [png] PNG-bild
        [svg] SVG-bild
       *[pdf] PDF
    }

rover-menu-copy-link = Kopiera länk

rover-document-link-copied = Länken kopierades

rover-document-trash = Flytta till papperskorgen i Drive

rover-document-saving = Hämtar { $name }

rover-document-saved = { $name } finns i Hämtade filer

rover-document-trashed-one = { $name } finns i papperskorgen i Drive

rover-document-trashed =
    { $count ->
        [one] { $count } dokument finns i papperskorgen i Drive
       *[other] { $count } dokument finns i papperskorgen i Drive
    }

rover-cloud-paused-metered = Synkroniseringen är pausad på en anslutning med begränsad eller avgiftsbelagd datatrafik

rover-cloud-paused-battery = Synkroniseringen är pausad när batterinivån är låg

rover-cloud-syncing-changes =
    { $count ->
        [one] Synkroniserar { $count } ändring
       *[other] Synkroniserar { $count } ändringar
    }

rover-cloud-usage = { $used } av { $total } används

rover-cloud-conflict = { $file } ändrades samtidigt på den här datorn och i { $provider }. Båda versionerna behålls. Den andra heter { $copy }.

rover-cloud-conflict-server = { $file } ändrades samtidigt på den här datorn och på servern. Båda versionerna behålls. Den andra heter { $copy }.

rover-cloud-conflict-show = Visa

rover-drive-foreign = Filerna på { $drive } tillhör ett annat konto, kanske från ett tidigare system. Du kan öppna dem men inte ändra dem. Kör { $command } i Terminal för att bli ägare till filerna.

rover-drive-foreign-copy = Kopiera kommando

rover-details = Detaljer

rover-details-items =
    { $count ->
        [one] { $count } objekt
       *[other] { $count } objekt
    }

rover-details-folders =
    { $folders ->
        [one] { $folders } mapp
       *[other] { $folders } mappar
    }

rover-details-files =
    { $files ->
        [one] { $files } fil
       *[other] { $files } filer
    }

rover-details-folders-and-files =
    { $folders ->
        [one] { $folders } mapp
       *[other] { $folders } mappar
    }, { $files ->
        [one] { $files } fil
       *[other] { $files } filer
    }

rover-details-size = Storlek

rover-details-where = Plats

rover-details-free-space = Ledigt utrymme

rover-details-free-space-value = { $free } av { $total }

rover-open-with = Öppna med

rover-open-with-default = Öppna

rover-open-with-fewer = Visa färre

rover-open-with-more =
    { $count ->
        [one] { $count } till
       *[other] { $count } till
    }

rover-pane-label = Filbläddrare

rover-empty-go-back = Gå tillbaka

rover-empty-go-home = Gå till Hem

rover-empty-denied-title = Du kan inte öppna den här mappen

rover-empty-denied-message = Du har inte behörighet att se innehållet.

rover-empty-missing-title = Mappen finns inte längre här

rover-empty-missing-message = Den kan ha flyttats, bytt namn eller raderats.

rover-empty-failed-title = Det gick inte att öppna mappen

rover-empty-no-matches-title = Inga träffar

rover-empty-no-matches-message = Ingenting här matchar ”{ $query }”.

rover-empty-clear-search = Rensa sökning

rover-empty-recent-title = Inget öppnat nyligen

rover-empty-recent-message = Filer du öppnar visas här.

rover-empty-folder-title = Mappen är tom

rover-trash-empty = Papperskorgen är tom

rover-trash-location = Papperskorgens plats

rover-trash-items =
    { $count ->
        [one] { $count } objekt
       *[other] { $count } objekt
    }

rover-trash-restore = Återställ

rover-quicklook-label = Förhandsvisning av { $name }

rover-quicklook-folder-subtitle = { $kind } · { $position } av { $count }

rover-quicklook-file-subtitle = { $kind } · { $size } · { $position } av { $count }

rover-preview-binary = Filen kan inte visas som text.

rover-chooser-save-as = Spara som

rover-chooser-files =
    { $count ->
        [one] { $count } fil
       *[other] { $count } filer
    }

rover-chooser-selected =
    { $count ->
        [one] { $count } vald
       *[other] { $count } valda
    }

rover-chooser-pick-folder = Välj en mapp

rover-chooser-pick-file = Välj en fil

rover-chooser-save = Spara

rover-chooser-select = Välj

rover-chooser-filter = Filtyp

rover-chooser-name = Namn

rover-chooser-untitled = Namnlöst

rover-chooser-file-name = Filnamn

rover-chooser-no-new-folder = Du kan inte skapa mappar här

rover-chooser-no-save = Du kan inte spara här

rover-chooser-replace-title =
    { $count ->
        [one] Vill du ersätta ”{ $name }”?
       *[other] Vill du ersätta { $count } filer?
    }

rover-chooser-replace-description =
    { $count ->
        [one] En fil med det här namnet finns redan här.
       *[other] { $names } finns redan här.
    }

rover-chooser-replace = Ersätt

rover-chooser-missing-folder = Det finns ingen mapp på { $path }

rover-menu-changes = Ändringar

rover-menu-share = Dela

rover-menu-more = Mer

rover-menu-quick-look = Snabbvisning

rover-menu-view-project-changes = Visa projektändringar

rover-menu-view-changes = Visa ändringar

rover-menu-commit-changes = Checka in ändringar

rover-menu-commit-file = Checka in den här filen

rover-menu-open-in-tab = Öppna i flik

rover-menu-remove-from-sidebar = Ta bort från sidofältet

rover-menu-add-to-sidebar = Lägg till i sidofältet

rover-menu-change-icon = Byt ikon…

rover-menu-keep-on-device = Behåll på den här enheten

rover-menu-copy-share-link = Kopiera delningslänk

rover-menu-open-in-browser = Öppna i webbläsaren

rover-menu-cut = Klipp ut

rover-menu-copy = Kopiera

rover-menu-duplicate = Duplicera

rover-menu-copy-paths =
    { $count ->
        [1] Kopiera sökväg
       *[other] Kopiera sökvägar
    }

rover-menu-rename = Byt namn

rover-menu-rename-several = Byt namn…

rover-menu-compress = Komprimera…

rover-menu-extract-here = Extrahera här

rover-menu-convert = Konvertera…

rover-menu-print = Skriv ut…

rover-menu-open-in-terminal = Öppna i Terminal

rover-menu-explore-space = Visa vad som tar plats

rover-menu-properties = Egenskaper

rover-menu-delete-permanently = Radera permanent…

rover-menu-move-to-trash = Flytta till papperskorgen

rover-menu-paste = Klistra in

rover-menu-search-here = Sök i den här mappen

rover-menu-terminal-here = Öppna Terminal här

rover-menu-sync-project = Synkronisera projekt

rover-menu-encrypt = Kryptera…

rover-menu-decrypt = Dekryptera

rover-menu-lock = Lås

rover-menu-change-lock = Ändra lösenord eller nyckel…

rover-menu-share-encrypted = Dela krypterat…

rover-lock-mark = Krypterad

rover-lock-mark-open = Upplåst

rover-menu-show-git-status = Visa Git-status…

rover-operation-label = Åtgärden { $title }

rover-operation-safe-to-eject = Säkert att mata ut

rover-operation-done =
    { $operation ->
        [copy] Kopierat
        [move] Flyttat
        [trash] Flyttat till papperskorgen
        [delete] Raderat
        [compress] Komprimerat
        [encrypt] Krypterat
        [decrypt] Dekrypterat
       *[extract] Extraherat
    }

rover-operation-running =
    { $operation ->
        [copy] Kopierar
        [move] Flyttar
        [trash] Flyttar till papperskorgen
        [delete] Raderar
        [compress] Komprimerar
        [encrypt] Krypterar
        [decrypt] Dekrypterar
       *[extract] Extraherar
    }

rover-operation-running-to =
    { $operation ->
        [copy] Kopierar till { $destination }
       *[move] Flyttar till { $destination }
    }

rover-operation-finalizing = Skrivningar slutförs

rover-operation-finalizing-to = Skrivningar till { $destination } slutförs

rover-operation-finalizing-unplug = Skrivningar slutförs. Koppla inte från enheten ännu.

rover-operation-preparing = Förbereder

rover-operation-failed = Misslyckades

rover-operation-finished-short = Klar

rover-operation-cancelled = Avbruten

rover-operation-do-not-unplug = Koppla inte från enheten ännu

rover-operation-finishing-writes = Skrivningar slutförs

rover-operation-moved-safely = Flyttat utan problem

rover-operation-copied-safely = Kopierat utan problem

rover-operation-finished =
    { $count ->
        [1] Klar
        [one] { $count } objekt klart
       *[other] { $count } objekt klara
    }

rover-operation-left-out =
    { $count ->
        [one] { $count } specialfil utelämnad
       *[other] { $count } specialfiler utelämnade
    }

rover-operation-items =
    { $count ->
        [one] { $done } av { $count } objekt
       *[other] { $done } av { $count } objekt
    }

rover-operation-bytes = { $done } av { $total }

rover-operation-bytes-rate = { $done } av { $total } · { $rate }/s

rover-operation-bytes-left = { $done } av { $total } · { $rate }/s · { $left } kvar

rover-operation-percent = { $percent } %

rover-operation-pause = Pausa

rover-operation-resume = Återuppta

rover-status-items =
    { $count ->
        [one] { $count } objekt
       *[other] { $count } objekt
    }

rover-status-selected =
    { $count ->
        [one] { $selected } av { $count } objekt markerat
       *[other] { $selected } av { $count } objekt markerade
    }

rover-status-selected-size =
    { $count ->
        [one] { $selected } av { $count } objekt markerat · { $size }
       *[other] { $selected } av { $count } objekt markerade · { $size }
    }

rover-status-free = { $size } ledigt

rover-sidebar-search = Sök i aktuell mapp

rover-sidebar-places = Platser

rover-place-home = Hem

rover-place-recent = Senaste

rover-place-trash = Papperskorg

rover-place-open-in-new-tab = Öppna i ny flik

rover-place-show = Visa { $name }

rover-sidebar-remove-named = Ta bort { $name } från sidofältet

rover-sidebar-drop = Släpp för att lägga till i sidofältet

rover-cloud-heading = Moln

rover-cloud-add-account = Lägg till ett molnkonto

rover-cloud-add-account-short = Lägg till ett konto

rover-cloud-add-google = Google Drive

rover-cloud-add-other = Andra tjänster…

rover-google-working-title = Ansluter till Google Drive

rover-google-browser-title = Fortsätt i webbläsaren

rover-google-browser-description = Logga in på Google där. Din Drive öppnas här när du är klar.

rover-google-browser-again = Öppna webbläsaren igen

rover-google-failed-title = Google Drive är inte anslutet

rover-cloud-sidebar-paused-metered = Pausad på en anslutning med begränsad eller avgiftsbelagd datatrafik

rover-cloud-sidebar-paused-battery = Pausad när batterinivån är låg

rover-drive-summary = { $free } ledigt av { $total }

rover-drive-eject = Mata ut

rover-drive-unmount = Avmontera

rover-drive-eject-named = Mata ut { $name }

rover-drive-unmount-named = Avmontera { $name }

rover-drive-ejecting = { $name } · Matar ut

rover-drive-unmounting = { $name } · Avmonterar

rover-drive-manage = Hantera disk…

rover-network-disconnect = Koppla från

rover-network-disconnect-named = Koppla från { $name }

rover-windows-asleep-title = Windows sover fortfarande

rover-windows-asleep-description = Windows försattes i dvala eller stängdes av med Snabbstart, så disken öppnas skrivskyddad. Om du vill ändra filer på den startar du Windows och håller ned Skift när du väljer Stäng av.

rover-windows-open-read-only = Öppna skrivskyddat

rover-windows-failed = Det gick inte att öppna { $name }

rover-toolbar-back = Tillbaka

rover-toolbar-forward = Framåt

rover-toolbar-parent = Överordnad mapp

rover-path-location = Plats

rover-path-matching = Matchande mappar

rover-path-edit = Redigera plats

rover-place-computer = Dator

rover-view = Visa

rover-view-list = Lista

rover-view-grid = Rutnät

rover-view-columns = Kolumner

rover-sort = Sortera

rover-sort-name = Namn

rover-sort-modified = Ändrad

rover-sort-size = Storlek

rover-sort-kind = Typ

rover-sort-ascending = Stigande

rover-sort-descending = Fallande

rover-sort-group-none = Gruppera inte

rover-sort-group-kind = Gruppera efter typ

rover-sort-group-date = Gruppera efter datum

rover-new = Ny

rover-new-tab = Ny flik

rover-tabs = Flikar

rover-tabs-close = Stäng flik

rover-more = Mer

rover-more-show-hidden = Visa dolda filer

rover-more-icon-size = Ikonstorlek

rover-more-smaller-icons = Mindre ikoner

rover-more-larger-icons = Större ikoner

rover-more-show-place = Visa { $name } i sidofältet

rover-more-go-to-location = Gå till plats

rover-connect-to-server = Anslut till server…

rover-more-refresh = Uppdatera

rover-key-ctrl = Ctrl

rover-key-alt = Alt

rover-key-shift = Skift

rover-vcs-panel = Versionshantering

rover-vcs-changes = Ändringar

rover-vcs-collapse = Fäll ihop versionshanteringen

rover-vcs-repository = Git-arkiv

rover-vcs-branch = Gren: { $branch }

rover-vcs-changed-files =
    { $count ->
        [one] { $count } ändrad fil
       *[other] { $count } ändrade filer
    }

rover-vcs-changed-files-counts =
    { $count ->
        [one] { $count } ändrad fil
       *[other] { $count } ändrade filer
    } · { $added } tillagda · { $modified } ändrade · { $deleted } raderade

rover-vcs-ahead = Före { $count }

rover-vcs-behind = Efter { $count }

rover-vcs-ahead-behind = Före { $ahead } · Efter { $behind }

rover-vcs-summary-changed = { $count } ändrade

rover-vcs-summary-ahead = före { $count }

rover-vcs-summary-behind = efter { $count }

rover-vcs-commit = Checka in

rover-vcs-sync = Synkronisera

rover-vcs-refresh = Uppdatera status för versionshanteringen

rover-vcs-changed-files-label = Ändrade filer

rover-vcs-no-changes = Inga lokala ändringar

rover-vcs-diff = Förhandsvisning av skillnader

rover-vcs-diff-loading = Läser in ändringarna

rover-vcs-diff-empty = Välj en fil för att förhandsvisa ändringarna

rover-vcs-message = Meddelande

rover-vcs-message-placeholder = Beskriv dina ändringar

rover-vcs-files = Filer

rover-vcs-syncing = Synkroniserar

rover-vcs-committing = Checkar in ändringar

rover-vcs-committed = Ändringar incheckade

rover-vcs-synced = Synkroniserat

rover-vcs-attention = Versionshanteringen kräver åtgärd

rover-vcs-status-conflicted = I konflikt

rover-vcs-status-deleted = Raderad

rover-vcs-status-added = Tillagd

rover-vcs-status-untracked = Ospårad

rover-vcs-status-renamed = Omdöpt

rover-vcs-status-modified = Ändrad

rover-vcs-status-ignored = Ignorerad

rover-vcs-trust-title = Visa Git-status för ”{ $folder }”?

rover-vcs-trust-description = Git följer den här mappens egna inställningar, som kan köra program. Gör det bara för mappar från någon du litar på.

rover-vcs-trust-confirm = Visa status

rover-view-files = Filer

rover-view-folder-columns = Mappkolumner

rover-name-field-folder = Mappnamn

rover-default-folder-name = Ny mapp

rover-default-file-name = Ny fil

rover-list-items =
    { $count ->
        [one] { $count } objekt
       *[other] { $count } objekt
    }

rover-list-reset-columns = Återställ kolumner

rover-list-resize = Ändra storlek på { $column }

rover-list-location = Plats

rover-list-deleted = Raderad

rover-cloud-unreachable = Anslut till internet för att öppna filer som inte finns på den här enheten

rover-details-contains = Innehåller

rover-details-duration = Längd

rover-details-dimensions = { $width } × { $height }

rover-vcs-status-unchanged = Oförändrad

rover-details-git-branch = { $state } på { $branch }

rover-group-folder = Mappar

rover-group-document = Dokument

rover-group-image = Bilder

rover-group-video = Videor

rover-group-audio = Ljud

rover-group-code = Text och kod

rover-group-archive = Arkiv

rover-group-package = Appar och paket

rover-group-file = Övrigt

rover-group-today = I dag

rover-group-yesterday = I går

rover-group-week = Föregående 7 dagar

rover-group-month = Föregående 30 dagar

rover-group-no-date = Inget datum

rover-kind-folder = Mapp

rover-kind-txt = Oformaterad text

rover-kind-pdf = PDF-dokument

rover-kind-rs = Rust-källkod

rover-kind-py = Python-skript

rover-kind-sh = Skalskript

rover-kind-html = Webbsida

rover-kind-css = Stilmall

rover-kind-svelte = Svelte-komponent

rover-kind-svg = SVG-bild

rover-kind-extension =
    { $kind ->
        [image] { $extension }-bild
        [video] { $extension }-video
        [audio] { $extension }-ljud
        [archive] { $extension }-arkiv
        [document] { $extension }-dokument
        [package] { $extension }-paket
       *[file] { $extension }-fil
    }

rover-kind-google =
    { $kind ->
        [document] Google Docs
        [spreadsheet] Google Sheets
        [presentation] Google Slides
        [drawing] Google Drawings
        [form] Google Forms
       *[other] Google-dokument
    }

rover-kind =
    { $kind ->
        [image] Bild
        [video] Video
        [audio] Ljud
        [archive] Arkiv
        [document] Dokument
        [package] Paket
       *[file] Fil
    }

rover-protocol-sftp = SFTP

rover-protocol-smb = Fildelning för Windows (SMB)

rover-protocol-ftp = FTP

rover-protocol-ftps = FTP med kryptering

rover-protocol-dav = WebDAV

rover-protocol-davs = WebDAV med kryptering

rover-protocol-nfs = NFS

rover-protocol-afp = Fildelning för Apple

rover-protocol-mtp = Telefon eller kamera

rover-protocol-gphoto2 = Kamera

rover-protocol-afc = iPhone eller iPad

rover-address-name = { $folder } på { $host }

rover-connect-invalid-address = Det ser inte ut som en serveradress
