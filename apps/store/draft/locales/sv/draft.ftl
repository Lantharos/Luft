draft-command-new-file = Ny fil
draft-command-open-file = Öppna fil…
draft-command-open-folder = Öppna mapp…
draft-command-close-folder = Stäng mapp
draft-command-save = Spara
draft-command-save-as = Spara som…
draft-command-save-all = Spara alla
draft-command-revert = Återgå till sparad version
draft-command-close-tab = Stäng flik
draft-command-close-other-tabs = Stäng övriga flikar
draft-command-next-tab = Nästa flik
draft-command-previous-tab = Föregående flik
draft-command-go-to-file = Gå till fil…
draft-command-show-commands = Visa alla kommandon…
draft-command-go-to-line = Gå till rad…
draft-command-find = Sök…
draft-command-replace = Ersätt…
draft-command-select-matches = Markera alla förekomster
draft-command-cursor-above = Lägg till markör ovanför
draft-command-cursor-below = Lägg till markör nedanför
draft-command-toggle-comment = Kommentera eller avkommentera
draft-command-trim-whitespace = Ta bort avslutande blanktecken
draft-command-toggle-sidebar = Visa eller dölj sidofältet
draft-command-toggle-wrap = Slå på eller stäng av automatisk radbrytning
draft-command-toggle-preview = Visa eller dölj Markdown-förhandsvisningen
draft-command-larger-text = Större text
draft-command-smaller-text = Mindre text
draft-command-reset-text-size = Återställ textstorleken
draft-command-change-language = Ändra språk…
draft-command-change-encoding = Ändra teckenkodning…
draft-command-change-indentation = Ändra indrag…
draft-command-change-default-indentation = Ändra standardindrag…
draft-command-change-line-endings = Ändra radslut…
draft-command-reveal = Visa i sidofältet
draft-command-show-in-rover = Visa i Rover
draft-command-copy-path = Kopiera sökväg
draft-key-ctrl = Ctrl
draft-key-alt = Alt
draft-key-shift = Skift
draft-key-tab = Tab
draft-menu-close = Stäng
draft-menu-close-others = Stäng övriga
draft-menu-open = Öppna
draft-menu-open-as-folder = Öppna som mapp
draft-sidebar-hide = Dölj sidofältet
draft-sidebar-show = Visa sidofältet
draft-preview = Förhandsvisning
draft-tabs = Öppna filer
draft-tab-close = Stäng { $name }
draft-sidebar-go-to-file = Gå till fil
draft-sidebar-open-folder = Öppna mapp…
draft-sidebar-collapse = Fäll ihop mappar
draft-status-cursors = { $count ->
    [one] { $count } markör
   *[other] { $count } markörer
}
draft-status-selected = { $count ->
    [one] { $count } markerat
   *[other] { $count } markerade
}
draft-status-position = Rad { $line }, kolumn { $column }
draft-status-tabs = Tabbtecken: { $width }
draft-status-spaces = Blanksteg: { $width }
draft-status-encoding-bom = { $encoding } BOM
draft-plain-text = Vanlig text
draft-editor-fold = Fäll ihop rad
draft-editor-unfold = Fäll ut rad
draft-editor-unfold-placeholder = fäll ut
draft-editor-folded = hopfälld kod
draft-editor-control-character = Styrtecken
draft-untitled = Namnlös
draft-untitled-numbered = Namnlös { $number }
draft-close-title = Spara ändringar i ”{ $name }”?
draft-close-title-files = { $count ->
    [one] Spara ändringar i { $count } fil?
   *[other] Spara ändringar i { $count } filer?
}
draft-close-description = Ändringarna går förlorade om du inte sparar dem.
draft-close-discard = Spara inte
draft-close-cancel = Avbryt
draft-close-save = Spara
draft-disk-changed = Filen ändrades på disken medan du redigerade den.
draft-disk-keep = Behåll mina ändringar
draft-disk-reload = Läs in igen
draft-disk-deleted = Filen raderades eller flyttades.
draft-disk-save-again = Spara den igen
draft-search-find = Sök
draft-search-replacement = Ersätt med
draft-search-replace = Ersätt
draft-search-replace-all = Ersätt alla
draft-search-show-replace = Visa ersättningsfältet
draft-search-hide-replace = Dölj ersättningsfältet
draft-search-match-case = Skiftlägeskänslig
draft-search-whole-word = Hela ord
draft-search-regex = Reguljärt uttryck
draft-search-previous = Föregående träff
draft-search-next = Nästa träff
draft-search-close = Stäng
draft-search-invalid = Ogiltigt mönster
draft-search-none = Inga resultat
draft-search-current = { $current } av { $total }
draft-search-at-least = { $count }+
draft-palette-placeholder = Gå till en fil
draft-palette-empty = Inga matchande filer
draft-palette-nothing = Inga träffar
draft-line-prompt = Skriv ett radnummer från 1 till { $lines }
draft-line-go = Gå till rad { $line }
draft-line-go-column = Gå till rad { $line }, kolumn { $column }
draft-line-of = av { $lines }
draft-pick-language = Välj ett språk
draft-pick-encoding = Välj en teckenkodning
draft-pick-line-endings = Välj radslut
draft-pick-indentation = Välj indrag
draft-pick-default-indentation = Välj indrag för nya filer
draft-encoding-save = Spara som { $encoding }
draft-encoding-save-bom = Spara som UTF-8 med BOM
draft-encoding-reopen = Öppna igen som { $encoding }
draft-line-endings-lf = Linux och macOS
draft-line-endings-crlf = Windows
draft-indentation-tabs = { $width ->
    [one] Tabbtecken, { $width } kolumn brett
   *[other] Tabbtecken, { $width } kolumner brett
}
draft-indentation-spaces = { $count ->
    [one] { $count } blanksteg
   *[other] { $count } blanksteg
}
draft-indentation-detect = Identifiera från innehållet
draft-encoding-western = Västeuropeisk ({ $code })
draft-encoding-central-european = Centraleuropeisk ({ $code })
draft-encoding-cyrillic = Kyrillisk ({ $code })
draft-encoding-greek = Grekisk ({ $code })
draft-encoding-turkish = Turkisk ({ $code })
draft-encoding-hebrew = Hebreisk ({ $code })
draft-encoding-arabic = Arabisk ({ $code })
draft-encoding-baltic = Baltisk ({ $code })
draft-encoding-vietnamese = Vietnamesisk ({ $code })
draft-encoding-japanese = Japansk ({ $code })
draft-encoding-chinese-simplified = Förenklad kinesiska ({ $code })
draft-encoding-chinese-traditional = Traditionell kinesiska ({ $code })
draft-encoding-korean = Koreansk ({ $code })
draft-error-read = Det gick inte att läsa { $path }
draft-error-not-text = Filen innehåller ingen text
draft-dialog-open-folder = Öppna mapp
