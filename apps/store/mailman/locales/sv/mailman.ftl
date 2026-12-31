mailman-header-search = Sök
mailman-header-mail = E-post
mailman-header-selected = { $count ->
    [one] { $count } vald
   *[other] { $count } valda
}
mailman-header-results = { $count ->
    [one] { $count } träff
   *[other] { $count } träffar
}
mailman-header-results-capped = { $count }+ träffar
mailman-header-unread = { $count ->
    [one] { $count } oläst
   *[other] { $count } olästa
}
mailman-header-conversations = { $count ->
    [one] { $count } konversation
   *[other] { $count } konversationer
}
mailman-header-message = Meddelande
mailman-header-back-to-mail = Tillbaka till e-posten
mailman-header-back = Tillbaka
mailman-header-back-tooltip = Tillbaka (Esc)
mailman-check-mail = Hämta ny e-post
mailman-check-mail-tooltip = Hämta ny e-post (F5)
mailman-view-inbox = Inkorgen
mailman-view-screener = Avsändargranskning
mailman-view-later = Senare
mailman-view-starred = Stjärnmarkerade
mailman-view-drafts = Utkast
mailman-view-sent = Skickat
mailman-view-archive = Arkiv
mailman-view-junk = Skräppost
mailman-view-trash = Papperskorg
mailman-view-newsletters = Nyhetsbrev
mailman-view-receipts = Kvitton
mailman-view-updates = Uppdateringar
mailman-sidebar-write = Skriv
mailman-sidebar-write-tooltip = Skriv (C)
mailman-sidebar-settings = Inställningar
mailman-sidebar-search = Sök i e-posten
mailman-sidebar-bundles = Grupper
mailman-sidebar-folders = Mappar
mailman-sidebar-count-capped = 999+
mailman-sidebar-folder-count = { $folder }, { $count }
mailman-sidebar-folder-count-tooltip = { $folder } · { $count }
mailman-status-cant-sync = { $email } kan inte synkroniseras
mailman-status-cant-sync-account = Ett konto kan inte synkroniseras
mailman-status-failure = { $failure }: { $reason }
mailman-status-sign-in-again = { $failure }, logga in igen
mailman-status-try-again-label = { $failure }, försök igen
mailman-status-signed-out = Utloggad
mailman-status-failed = Kan inte synkronisera
mailman-status-sign-in = Logga in
mailman-status-try-again = Försök igen
mailman-welcome-title = Din e-post utan brus
mailman-welcome-body = Lägg till ett konto för att hämta din e-post. Nya avsändare väntar i Avsändargranskning, nyhetsbrev och kvitton grupperas och allt finns ett kortkommando bort.
mailman-welcome-add = Lägg till ett konto…
mailman-list-label = Konversationer
mailman-list-draft = Utkast
mailman-list-no-subject = (inget ämne)
mailman-list-archive = Arkivera
mailman-list-archive-tooltip = Arkivera (E)
mailman-list-later = Senare
mailman-list-later-tooltip = Senare (B)
mailman-list-delete = Radera
mailman-list-delete-tooltip = Radera (#)
mailman-summary-new-senders = Nya avsändare
mailman-summary-waiting = { $count ->
    [one] { $count } väntar
   *[other] { $count } väntar
}
mailman-summary-new = { $count ->
    [one] { $count } ny
   *[other] { $count } nya
}
mailman-empty-inbox-title = Inkorgen är tom
mailman-empty-inbox = Allt är omhändertaget.
mailman-empty-screener-title = Inga nya avsändare
mailman-empty-screener = Nya avsändare väntar här tills du släpper in dem.
mailman-empty-later-title = Inget till senare
mailman-empty-later = Tryck på B i en konversation för att få tillbaka den när det passar dig.
mailman-empty-starred-title = Inget stjärnmarkerat
mailman-empty-starred = Tryck på S för att stjärnmarkera det som är viktigt.
mailman-empty-drafts-title = Inga utkast
mailman-empty-drafts = Oavslutade meddelanden sparas här.
mailman-empty-sent-title = Inget skickat ännu
mailman-empty-sent = Meddelanden du skickar visas här.
mailman-empty-archive-title = Arkivet är tomt
mailman-empty-archive = Tryck på E för att arkivera en konversation.
mailman-empty-junk-title = Ingen skräppost
mailman-empty-junk = Meddelanden som markeras som skräppost hamnar här.
mailman-empty-trash-title = Papperskorgen är tom
mailman-empty-trash = Raderade meddelanden stannar här ett tag.
mailman-empty-search-title = Inga träffar
mailman-empty-search = Ingenting hittades för ”{ $query }”.
mailman-empty-folder-title = Ingenting här
mailman-empty-folder = Den här mappen är tom.
mailman-menu-move-to-inbox = Flytta till inkorgen
mailman-menu-archive = Arkivera
mailman-menu-mark-read = Markera som läst
mailman-menu-mark-unread = Markera som oläst
mailman-menu-remove-star = Ta bort stjärnmarkering
mailman-menu-star = Stjärnmarkera
mailman-menu-back-now = Tillbaka till inkorgen nu
mailman-menu-move-to = Flytta till { $folder }
mailman-menu-junk = Markera som skräppost
mailman-menu-screen-out = Avvisa { $sender }
mailman-menu-delete = Radera
mailman-menu-delete-forever = Radera permanent
mailman-menu-more = Mer
mailman-menu-expand-all = Fäll ut alla
mailman-later = Senare
mailman-later-today = Senare i dag
mailman-later-tomorrow = I morgon bitti
mailman-later-weekend = I helgen
mailman-later-next-week = Nästa vecka
mailman-later-month = Om en månad
mailman-send-later-hour = Om en timme
mailman-send-later-tomorrow = I morgon bitti
mailman-send-later-monday = På måndag morgon
mailman-reminder-day = Om en dag
mailman-reminder-three-days = Om 3 dagar
mailman-reminder-week = Om en vecka
mailman-reminder-chip-day = Påminnelse om en dag
mailman-reminder-chip-three-days = Påminnelse om 3 dagar
mailman-reminder-chip-week = Påminnelse om en vecka
mailman-undo = Ångra
mailman-done-archived = { $count ->
    [1] Arkiverad
    [one] Arkiverad
   *[other] Arkiverade { $count } konversationer
}
mailman-done-trashed = { $count ->
    [1] Flyttad till papperskorgen
    [one] Flyttad till papperskorgen
   *[other] Flyttade { $count } konversationer till papperskorgen
}
mailman-done-junk = { $count ->
    [1] Markerad som skräppost
    [one] Markerad som skräppost
   *[other] Markerade { $count } konversationer som skräppost
}
mailman-done-inbox = { $count ->
    [1] Flyttad till inkorgen
    [one] Flyttad till inkorgen
   *[other] Flyttade { $count } konversationer till inkorgen
}
mailman-done-deleted = { $count ->
    [1] Raderad permanent
    [one] Raderad permanent
   *[other] Raderade { $count } konversationer permanent
}
mailman-done-moved = Flyttad till { $folder }
mailman-done-moved-folder = Flyttad till mapp
mailman-done-snoozed = Tillbaka { $when }
mailman-done-approved = { $address } kan nå din inkorg
mailman-done-screened-out = { $address } avvisas
mailman-unsubscribe-in-browser = Slutför avregistreringen i webbläsaren
mailman-unsubscribed = Avregistrerad från e-post från { $sender }
mailman-reader-saved = Sparad
mailman-reader-open = Öppna
mailman-reader-save = Spara…
mailman-reader-to = till { $recipients }
mailman-reader-me = mig
mailman-reader-undisclosed = till ej angivna mottagare
mailman-reader-continue = Fortsätt skriva
mailman-reader-reply = Svara
mailman-reader-reply-tooltip = Svara (R)
mailman-reader-reply-all = Svara alla
mailman-reader-forward = Vidarebefordra
mailman-reader-pictures-hidden = Bilderna är dolda
mailman-reader-pictures-hidden-trackers = { $count ->
    [1] Bilderna är dolda, en spårare blockerad
    [one] Bilderna är dolda, en spårare blockerad
   *[other] Bilderna är dolda, { $count } spårare blockerade
}
mailman-reader-trackers-blocked = { $count ->
    [1] En spårare blockerades
    [one] En spårare blockerades
   *[other] { $count } spårare blockerades
}
mailman-reader-show = Visa
mailman-reader-always = Alltid från { $sender }
mailman-reader-show-pictures = Visa bilder
mailman-reader-show-quoted = Visa citerad text
mailman-reader-hide-quoted = Dölj citerad text
mailman-reader-body = Meddelande
mailman-reader-messages = { $count ->
    [one] { $count } meddelande
   *[other] { $count } meddelanden
}
mailman-reader-messages-category =
    { $count ->
        [one] { $count } meddelande
       *[other] { $count } meddelanden
    } · { $category ->
        [newsletter] Nyhetsbrev
        [receipt] Kvitto
       *[notification] Uppdatering
    }
mailman-reader-unsubscribe = Avsluta prenumeration
mailman-reader-first-time = <b>{ $sender }</b> skriver till dig för första gången.
mailman-reader-screen-out = Avvisa
mailman-reader-let-in = Släpp in
mailman-reader-earlier = { $count ->
    [one] { $count } tidigare meddelande
   *[other] { $count } tidigare meddelanden
}
mailman-reader-arriving = Det här meddelandet håller fortfarande på att hämtas
mailman-actions-move-to-inbox = Flytta till inkorgen
mailman-actions-star = Stjärnmarkera
mailman-actions-remove-star = Ta bort stjärnmarkering
mailman-actions-star-tooltip = Stjärnmarkera (S)
mailman-actions-mark-unread = Markera som oläst
mailman-actions-mark-unread-tooltip = Markera som oläst (Shift+U)
mailman-empty-reader-unread = { $count ->
    [one] { $count } oläst konversation
   *[other] { $count } olästa konversationer
}
mailman-empty-reader = Inget valt
mailman-empty-reader-keys = <kbd>J</kbd> och <kbd>K</kbd> bläddrar i e-posten, <kbd>E</kbd> arkiverar och <kbd>Ctrl K</kbd> hittar allt
mailman-command-compose = Skriv ett meddelande
mailman-command-search = Sök i e-posten
mailman-command-archive = Arkivera
mailman-command-delete = Radera
mailman-command-later = Senare…
mailman-command-star = Stjärnmarkera eller ta bort stjärnmarkering
mailman-command-unread = Markera som oläst
mailman-command-read = Markera som läst
mailman-command-reply = Svara
mailman-command-reply-all = Svara alla
mailman-command-forward = Vidarebefordra
mailman-command-junk = Markera som skräppost
mailman-command-inbox = Flytta till inkorgen
mailman-command-choose = Markera eller avmarkera konversationen
mailman-command-choose-all = Markera alla visade konversationer
mailman-command-next = Nästa konversation
mailman-command-previous = Föregående konversation
mailman-command-open = Öppna konversation
mailman-command-close = Tillbaka till listan
mailman-command-expand = Visa alla meddelanden
mailman-command-go = Gå till { $folder }
mailman-command-move = Flytta till { $folder }
mailman-command-sync = Hämta ny e-post
mailman-command-settings = Inställningar
mailman-command-add-account = Lägg till ett konto…
mailman-command-screener-off = Stäng av avsändargranskningen
mailman-command-screener-on = Slå på avsändargranskningen
mailman-command-bundles-off = Visa nyhetsbrev, kvitton och uppdateringar i inkorgen
mailman-command-bundles-on = Gruppera nyhetsbrev, kvitton och uppdateringar
mailman-command-shortcuts = Kortkommandon
mailman-command-quit = Avsluta Mailman
mailman-palette-commands = Skriv ett kommando
mailman-palette-commands-search = Skriv ett kommando eller sök efter e-post
mailman-palette-search = Sök i e-posten efter ”{ $query }”
mailman-shortcuts-title = Kortkommandon
mailman-shortcuts-description = Tryck på Ctrl+K var som helst för att hitta ett kommando.
mailman-shortcuts-done = Klar
mailman-key-shift = Skift
mailman-key-ctrl = Ctrl
mailman-key-enter = Enter
mailman-key-escape = Esc
