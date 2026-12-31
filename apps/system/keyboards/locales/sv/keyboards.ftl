keyboards-sidebar-layouts = Tangentbordslayouter
keyboards-sidebar-methods = Inmatningsmetoder
keyboards-new-layout = Ny tangentbordslayout
keyboards-new-method = Ny inmatningsmetod
keyboards-welcome = Skriv som du vill
keyboards-welcome-layout = Skapa en layout…
keyboards-welcome-method = Skapa en inmatningsmetod…
keyboards-tabs = Vad vill du redigera?
keyboards-tab-settings = Inställningar
keyboards-undo = Ångra
keyboards-redo = Gör om
keyboards-more = Mer
keyboards-name = Namn
keyboards-short-name = Kortnamn
keyboards-language = Språk
keyboards-cancel = Avbryt
keyboards-create = Skapa
keyboards-import-file = Importera en fil…
keyboards-remove = Ta bort
keyboards-search = Sök
keyboards-no-matches = Inga träffar
keyboards-in-sources = Bland dina inmatningskällor
keyboards-add-to-sources = Lägg till bland inmatningskällorna
keyboards-saved = Sparad
keyboards-delete = { $kind ->
    [layout] Radera layout
   *[method] Radera inmatningsmetod
}
keyboards-delete-title = { $kind ->
    [layout] Radera den här layouten?
   *[method] Radera den här inmatningsmetoden?
}
keyboards-delete-description = Den tas också bort från dina inmatningskällor.
keyboards-delete-confirm = Radera
keyboards-new-layout-start-from = Utgå från
keyboards-new-layout-search = Sök efter layouter
keyboards-new-layout-default-name = { $name } (egen)
keyboards-new-method-placeholder = Min inmatningsmetod
keyboards-layout-tab-keys = Tangenter
keyboards-layout-tab-dead = Döda tangenter
keyboards-layout-export-symbols = Exportera layoutfil…
keyboards-layout-export-keymap = Exportera som fullständig tangentkarta…
keyboards-layout-export-compose = Exportera döda tangenter som Compose-fil…
keyboards-layout-export-klc = Exportera för Windows…
keyboards-shape = { $shape }-tangentbord
keyboards-keyboard = Tangentbord
keyboards-layer = Nivå som visas på tangenterna
keyboards-layer-all = Alla
keyboards-issues = Bör ses över
keyboards-inspector-label = Vad tangenten skriver
keyboards-inspector-edit = Redigera { $name }
keyboards-inspector-edit-dead = Redigera död tangent
keyboards-placing = Välj en tangent för { $name }
keyboards-try-layout = Prova layouten
keyboards-try-layout-placeholder = Skriv för att prova layouten
keyboards-level-alone = Utan modifierartangent
keyboards-level-shift = Med Skift
keyboards-level-altgr = Med AltGr
keyboards-level-shift-altgr = Med Skift och AltGr
keyboards-level-short-alone = Utan modifierare
keyboards-level-short-shift = Skift
keyboards-level-short-altgr = AltGr
keyboards-level-short-shift-altgr = Skift AltGr
keyboards-level-described = { $level }: { $name }
keyboards-key-ctrl = Ctrl
keyboards-key-super = Super
keyboards-key-alt = Alt
keyboards-key-altgr = AltGr
keyboards-key-menu = Meny
keyboards-key-back = Tillbaka
keyboards-key-backspace = Backsteg
keyboards-key-tab = Tab
keyboards-key-enter = Retur
keyboards-key-caps-lock = Caps Lock
keyboards-key-shift = Skift
keyboards-key-space = Mellanslag
keyboards-key-escape = Esc
keyboards-key-compose = Compose
keyboards-key-left-alt = Vänster Alt
keyboards-key-right-alt = Höger Alt
keyboards-key-right-ctrl = Höger Ctrl
keyboards-key-right-super = Höger Super
keyboards-key-scroll-lock = Scroll Lock
keyboards-key-print-screen = Print Screen
keyboards-key-shift-lock = Skiftlås
keyboards-character-small = Liten latinsk bokstav { $letter }
keyboards-character-capital = Stor latinsk bokstav { $letter }
keyboards-character-digit = { $digit ->
    [0] Siffran noll
    [1] Siffran ett
    [2] Siffran två
    [3] Siffran tre
    [4] Siffran fyra
    [5] Siffran fem
    [6] Siffran sex
    [7] Siffran sju
    [8] Siffran åtta
   *[9] Siffran nio
}
keyboards-symbol-dead-own = Död tangent: { $name }
keyboards-symbol-dead-standard = Död tangent, { $name }
keyboards-symbol-compose = Startar en Compose-sekvens
keyboards-symbol-nothing = Ingenting
keyboards-picker = Välj ett tecken
keyboards-picker-search = Sök efter tecken
keyboards-picker-own-dead = Dina döda tangenter
keyboards-picker-standard-dead = Vanliga döda tangenter
keyboards-picker-compose = Compose-tangent
keyboards-picker-named = Tangenten { $keysym }
keyboards-dead-new = Ny död tangent
keyboards-dead-empty = Inga döda tangenter ännu
keyboards-dead-standard-heading = Standard
keyboards-dead-has-problems = Har resultat att granska
keyboards-dead-edit-details = Redigera detaljer
keyboards-dead-details = Detaljer för { $name }
keyboards-dead-symbol = På tangenten
keyboards-dead-spacing = Med mellanslag
keyboards-dead-place = Placera på en tangent
keyboards-dead-place-again = Placera på en annan tangent
keyboards-dead-add-capitals = Lägg till stora bokstäver
keyboards-dead-remove = Ta bort död tangent
keyboards-dead-copy = Skapa en redigerbar kopia
keyboards-dead-unplaced = Inte placerad på någon tangent ännu
keyboards-dead-where = { $level ->
    [1] med Skift på tangenten { $key }
    [2] med AltGr på tangenten { $key }
    [3] med Skift och AltGr på tangenten { $key }
   *[0] på tangenten { $key }
}
keyboards-dead-default-name = Död tangent { $number }
keyboards-dead-capitals-added = { $count ->
    [one] Lade till { $count } stor bokstav
   *[other] Lade till { $count } stora bokstäver
}
keyboards-dead-capitals-none = Varje bokstav har redan en versal
keyboards-try-dead = Prova { $name }
keyboards-try-dead-placeholder = Skriv för att prova { $name }
keyboards-dead-standard = { $keysym ->
    [dead_acute] Akut
    [dead_grave] Grav
    [dead_circumflex] Cirkumflex
    [dead_tilde] Tilde
    [dead_diaeresis] Trema
    [dead_abovering] Ring ovanför
    [dead_cedilla] Cedilj
    [dead_caron] Hake
    [dead_macron] Makron
    [dead_breve] Breve
    [dead_abovedot] Punkt ovanför
    [dead_doubleacute] Dubbel akut
    [dead_ogonek] Ogonek
    [dead_belowdot] Punkt under
    [dead_hook] Krok
    [dead_horn] Horn
    [dead_stroke] Streck
    [dead_belowcomma] Komma under
    [dead_belowmacron] Makron under
    [dead_belowring] Ring under
    [dead_belowcircumflex] Cirkumflex under
    [dead_belowtilde] Tilde under
    [dead_belowbreve] Breve under
    [dead_belowdiaeresis] Trema under
    [dead_invertedbreve] Omvänt breve
    [dead_doublegrave] Dubbel grav
    [dead_abovecomma] Komma ovanför
    [dead_abovereversedcomma] Omvänt komma ovanför
    [dead_iota] Jota
    [dead_currency] Valuta
    [dead_greek] Grekisk
    [dead_voiced_sound] Tonande ljud
   *[other] { $spelled }
}
keyboards-pair-key = Tangent
keyboards-pair-makes = Ger
keyboards-pair-options = Alternativ
keyboards-pair-search = Sökresultat
keyboards-pair-add = Lägg till ett resultat
keyboards-pair-leads-into = Leder till { $name }
keyboards-pair-lead-into = Låt leda till { $name }
keyboards-pair-make-text = Skapa text i stället
keyboards-pair-no-key = Tryck på tangenten som ska följa den döda tangenten
keyboards-pair-one-key = Bara en tangent kan följa en död tangent
keyboards-pair-repeated = { $key } har redan ett resultat
keyboards-pair-no-result = Skriv vad det ska ge
keyboards-pair-untypeable = Ingen tangent skriver { $key }
keyboards-issue-unplaced = { $name } finns inte på någon tangent ännu
keyboards-issue-loop = { $name } leder tillbaka till sig själv
keyboards-issue-pairs = { $count ->
    [one] { $name } har ett resultat att granska
   *[other] { $name } har { $count } resultat att granska
}
keyboards-issue-silent = { $count ->
    [one] En tangent skriver ingenting
   *[other] { $count } tangenter skriver ingenting
}
keyboards-issue-repeated = { $character } finns på { $count } tangenter
keyboards-issue-shared = AltGr och Compose finns båda på { $key }
keyboards-settings-either-alt = Valfri Alt
keyboards-settings-none = Ingen
keyboards-settings-swap-escape = Bytt plats med Esc
keyboards-settings-nothing = Ingenting
keyboards-settings-works-as = Fungerar som { $key }
keyboards-settings-starts-from = Utgår från
keyboards-method-tab-rules = Ersättningar
keyboards-method-tab-words = Ord
keyboards-method-tab-sequences = Sekvenser
keyboards-method-export = Exportera inmatningsmetod…
keyboards-method-rules-add = Lägg till ersättning
keyboards-method-rules-empty = Inga ersättningar ännu
keyboards-method-words-add = Lägg till ord
keyboards-method-words-empty = Inga ord ännu
keyboards-method-sequences-add = Lägg till sekvens
keyboards-method-sequences-empty = Inga sekvenser ännu
keyboards-method-sequence-key = Sekvenstangent
keyboards-method-page-size = Antal alternativ som visas åt gången
keyboards-method-learn = Lär sig av dina val
keyboards-entry-keys = Du skriver
keyboards-entry-text = Du får
keyboards-entry-after = Endast efter
keyboards-entry-anywhere = Var som helst
keyboards-entry-repeated = Samma tangenter som för en annan post. Bara den sista posten används.
keyboards-try-method = Prova inmatningsmetoden
keyboards-try-method-placeholder = Skriv för att prova
keyboards-try-candidates = Förslag
keyboards-try-candidates-page = { $first }–{ $last } av { $total }
keyboards-view-edit = Redigera
keyboards-view-copy = Skapa en kopia att redigera…
keyboards-try-clear = Rensa
