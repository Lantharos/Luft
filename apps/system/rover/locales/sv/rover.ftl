rover-cancel = Avbryt
rover-close = Stäng
rover-open = Öppna
rover-dismiss = Stäng
rover-new-folder = Ny mapp
rover-new-file = Ny fil
rover-free-up-space = Frigör utrymme
rover-empty-trash = Töm papperskorgen
rover-history-undo = Ångra
rover-history-redo = Gör om
rover-history-undone = Ändringen ångrades
rover-history-redone = Ändringen gjordes om
rover-history-permissions = Behörigheterna ändrades
rover-cloud-mark-online = Endast online, hämtas när filen öppnas
rover-cloud-mark-local = På den här enheten
rover-cloud-mark-syncing = Synkroniserar
rover-cloud-freeing = Skickar ändringar till molnet innan utrymme frigörs
rover-cloud-freed = Utrymme frigjort
rover-cloud-link-copied = Delningslänken kopierades
rover-cloud-sign-in-again = Logga in igen i Inställningar
rover-cloud-offline = Offline
rover-cloud-offline-kept = Offline, visar det som finns på den här enheten
rover-cloud-connecting = Ansluter
rover-cloud-not-connected = Inte ansluten
rover-document-open = { $kind ->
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
rover-document-trash = Flytta till papperskorgen i Drive
rover-document-saving = Hämtar { $name }
rover-cloud-paused-metered = Synkroniseringen är pausad på en anslutning med begränsad eller avgiftsbelagd datatrafik
rover-cloud-paused-battery = Synkroniseringen är pausad när batterinivån är låg
rover-cloud-syncing-changes = { $count ->
    [one] Synkroniserar { $count } ändring
   *[other] Synkroniserar { $count } ändringar
}
rover-cloud-conflict = { $file } ändrades både här och i { $provider }. Båda behålls. Den andra heter { $copy }.
rover-cloud-conflict-show = Visa
rover-drive-owner-notice = Ett annat konto äger { $drive }. Ändringar kanske inte fungerar.
rover-drive-foreign = Filerna på { $drive } tillhör ett annat konto, kanske från ett tidigare system. Du kan öppna dem men inte ändra dem. Kör { $command } i Terminal för att bli ägare till filerna.
rover-drive-foreign-copy = Kopiera kommando
rover-details = Detaljer
rover-details-items = { $count ->
    [one] { $count } objekt
   *[other] { $count } objekt
}
rover-details-size = Storlek
rover-details-where = Plats
rover-open-with = Öppna med
rover-open-in-default = Standard
rover-open-in-other = Andra appar
rover-open-in-none = Inga andra appar hittades.
rover-pane-label = Filbläddrare
rover-empty-go-back = Gå tillbaka
rover-empty-go-home = Gå till Hem
rover-empty-denied-title = Du kan inte öppna den här mappen
rover-empty-denied-message = Du har inte behörighet att se innehållet.
rover-empty-missing-title = Mappen finns inte längre här
rover-empty-missing-message = Den kan ha flyttats, bytt namn eller raderats.
rover-empty-locked-title = Den här mappen är krypterad
rover-empty-disconnected-title = Inte ansluten till den här servern
rover-empty-failed-title = Det gick inte att öppna mappen
rover-empty-no-matches-title = Inga träffar
rover-empty-clear-search = Rensa sökning
rover-empty-recent-title = Inget öppnat nyligen
rover-empty-folder-title = Mappen är tom
rover-trash-empty = Papperskorgen är tom
rover-trash-location = Papperskorgens plats
rover-trash-restore = Återställ
rover-quicklook-label = Förhandsvisning av { $name }
rover-quicklook-folder-subtitle = { $kind } · { $position } av { $count }
rover-quicklook-file-subtitle = { $kind } · { $size } · { $position } av { $count }
rover-preview-source = Visa källa
rover-chooser-save-as = Spara som
rover-chooser-files = { $count ->
    [one] { $count } fil
   *[other] { $count } filer
}
rover-chooser-selected = { $count ->
    [one] { $count } vald
   *[other] { $count } valda
}
rover-chooser-pick-folder = Välj en mapp
rover-chooser-pick-file = Välj en fil
rover-chooser-save = Spara
rover-chooser-select = Välj
rover-chooser-filter = Filtyp
rover-chooser-untitled = Namnlöst
rover-chooser-file-name = Filnamn
rover-chooser-no-save = Du kan inte spara här
rover-chooser-replace-title = { $count ->
    [one] Vill du ersätta ”{ $name }”?
   *[other] Vill du ersätta { $count } filer?
}
rover-chooser-replace-description = { $count ->
    [one] En fil med det här namnet finns redan här.
   *[other] { $names } finns redan här.
}
rover-chooser-replace = Ersätt
rover-menu-show-in-folder = Visa i mapp
rover-menu-more = Mer
rover-menu-quick-look = Snabbvisning
rover-menu-open-in = Öppna i
rover-menu-open-in-tab = Öppna i flik
rover-menu-remove-from-sidebar = Ta bort från sidofältet
rover-menu-add-to-sidebar = Lägg till i sidofältet
rover-menu-change-icon = Byt ikon…
rover-menu-keep-on-device = Behåll på den här enheten
rover-menu-copy-share-link = Kopiera delningslänk
rover-menu-open-in-browser = Öppna i webbläsaren
rover-menu-duplicate = Duplicera
rover-menu-copy-paths = { $count ->
    [1] Kopiera sökväg
    [one] Kopiera sökväg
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
rover-menu-search-here = Sök i den här mappen
rover-menu-terminal-here = Öppna Terminal här
rover-menu-encrypt = Kryptera…
rover-menu-decrypt = Dekryptera
rover-menu-lock = Lås
rover-menu-change-lock = Ändra lösenord eller nyckel…
rover-menu-share-encrypted = Dela krypterat…
rover-lock-mark = Krypterad
rover-lock-mark-open = Upplåst
rover-operation-safe-to-eject = Säkert att mata ut
rover-operation-done = { $operation ->
    [copy] Kopierat
    [move] Flyttat
    [trash] Flyttat till papperskorgen
    [delete] Raderat
    [compress] Komprimerat
    [encrypt] Krypterat
    [decrypt] Dekrypterat
   *[extract] Extraherat
}
rover-operation-running = { $operation ->
    [copy] Kopierar
    [move] Flyttar
    [trash] Flyttar till papperskorgen
    [delete] Raderar
    [compress] Komprimerar
    [encrypt] Krypterar
    [decrypt] Dekrypterar
   *[extract] Extraherar
}
rover-operation-finalizing = Skrivningar slutförs
rover-operation-finalizing-unplug = Skrivningar slutförs. Koppla inte från enheten ännu.
rover-operation-preparing = Förbereder
rover-operation-failed = Misslyckades
rover-operation-cancelled = Avbruten
rover-operation-left-out = { $count ->
    [one] { $count } specialfil utelämnad
   *[other] { $count } specialfiler utelämnade
}
rover-operation-items = { $count ->
    [one] { $done } av { $count } objekt
   *[other] { $done } av { $count } objekt
}
rover-operation-bytes = { $done } av { $total }
rover-operation-bytes-rate = { $done } av { $total } · { $rate }/s
rover-operation-bytes-left = { $done } av { $total } · { $rate }/s · { $left } kvar
rover-operation-percent = { $percent } %
rover-operation-pause = Pausa
rover-operation-resume = Återuppta
rover-status-items = { $count ->
    [one] { $count } objekt
   *[other] { $count } objekt
}
rover-status-selected = { $count ->
    [one] { $selected } av { $count } objekt markerat
   *[other] { $selected } av { $count } objekt markerade
}
rover-status-selected-size = { $count ->
    [one] { $selected } av { $count } objekt markerat · { $size }
   *[other] { $selected } av { $count } objekt markerade · { $size }
}
rover-status-free = { $size } ledigt
rover-place-home = Hem
rover-place-recent = Senaste
rover-place-trash = Papperskorg
rover-place-open-in-new-tab = Öppna i ny flik
rover-place-show = Visa { $name }
rover-sidebar-drop = Släpp för att lägga till i sidofältet
rover-cloud-add-account = Lägg till ett molnkonto
rover-cloud-add-google = Google Drive
rover-cloud-add-other = Andra tjänster…
rover-google-working-title = Ansluter till Google Drive
rover-google-browser-description = Din Drive öppnas här när du är klar.
rover-google-browser-again = Öppna webbläsaren igen
rover-drive-summary = { $free } ledigt av { $total }
rover-drive-eject = Mata ut
rover-drive-unmount = Avmontera
rover-drive-eject-named = Mata ut { $name }
rover-drive-unmount-named = Avmontera { $name }
rover-drive-manage = Hantera disk…
rover-network-disconnect = Koppla från
rover-network-disconnect-named = Koppla från { $name }
rover-windows-asleep-title = Windows sover fortfarande
rover-windows-asleep-description = Disken är skrivskyddad. Håll ned Skift när du väljer Stäng av i Windows.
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
rover-tabs-close = Stäng flik
rover-more = Mer
rover-more-show-hidden = Visa dolda filer
rover-more-icon-size = Ikonstorlek
rover-more-go-to-location = Gå till plats
rover-connect-to-server = Anslut till server…
rover-more-refresh = Uppdatera
rover-key-ctrl = Ctrl
rover-key-alt = Alt
rover-key-shift = Skift
rover-key-delete = Delete
rover-view-files = Filer
rover-view-folder-columns = Mappkolumner
rover-name-field-folder = Mappnamn
rover-default-folder-name = Ny mapp
rover-default-file-name = Ny fil
rover-list-items = { $count ->
    [one] { $count } objekt
   *[other] { $count } objekt
}
rover-list-reset-columns = Återställ kolumner
rover-list-resize = Ändra storlek på { $column }
rover-list-location = Plats
rover-list-deleted = Raderad
rover-cloud-unreachable = Anslut till internet för att öppna den här filen
rover-details-contains = Innehåller
rover-details-duration = Längd
rover-details-dimensions = { $width } × { $height }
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
rover-address-name = { $folder } på { $host }
rover-connect-invalid-address = Det ser inte ut som en serveradress
rover-create = Skapa
rover-original-changed = Originalet ändrades medan det kopierades, så båda kopiorna behölls.
rover-apply-mode = Tillämpa
rover-archive-zip = ZIP
rover-archive-tar = Tar + Zstandard
rover-search-more = { $count ->
    [one] Första träffen
   *[other] De första { $count } träffarna
}
rover-paste-into = Klistra in i mapp
rover-filter-folder = Sök i mappen
rover-history-changed = Objektet ändrades eller flyttades. Det lämnades orört.
rover-history-incomplete = Vissa namn kunde inte återställas. Visa dolda filer för att hitta objekt som börjar med .rover-rename-.
rover-vault-settings = Kryptering…
rover-vault-actions = Kryptering
rover-vault-lock-now = Lås { $name }
rover-vault-recovery-safe = Jag har sparat min återställningsnyckel
rover-cloud-online-document = Onlinedokument
rover-cloud-remove-question = Flytta { $name } till Drives papperskorg?
rover-cloud-try-again = Försök igen
rover-vault-confirm-recovery = Förvara nyckeln på ett säkert ställe innan du stänger.
rover-cloud-remove-several = { $count ->
    [one] Flytta { $count } objekt till Drives papperskorg?
   *[other] Flytta { $count } objekt till Drives papperskorg?
}
rover-preview-unavailable = Ingen förhandsvisning tillgänglig
rover-preview-previous-page = Föregående sida
rover-preview-next-page = Nästa sida
