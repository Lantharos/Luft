mailman-dialog-attach = Bifoga filer
mailman-dialog-save-attachment = Spara bilaga
mailman-notify-new = { $count ->
    [one] { $count } nytt meddelande
   *[other] { $count } nya meddelanden
}
mailman-notify-open = Öppna
mailman-notify-no-reply = Inget svar ännu
mailman-signed-in-page = Du är inloggad. Du kan stänga fliken och gå tillbaka till Mailman.
mailman-error-no-password = Nyckelringen saknar lösenord för det här kontot
mailman-error-google-not-set-up = Inloggning med Google är inte konfigurerad
mailman-error-no-code = Inloggningssidan returnerade ingen kod
mailman-error-sign-in-timeout = Inloggningen tog för lång tid
mailman-error-no-refresh = Leverantören tillät inte fortsatt inloggning
mailman-error-unencrypted = Servern använder inte kryptering, så kontot lades inte till
mailman-error-redirect-unencrypted = Servern skickade inloggningen till en okrypterad adress
mailman-error-sign-in-failed = Inloggningen misslyckades: { $error }
mailman-error-sign-in-status = Inloggningen misslyckades ({ $status })
mailman-error-sign-in-cancelled = Inloggningen avbröts ({ $error })
mailman-error-sign-in-as = Logga in som { $email } för att använda kontot
mailman-error-account-gone = Kontot finns inte längre
mailman-error-that-account-gone = Det kontot finns inte längre
mailman-error-not-imap = Kontot använder inte IMAP
mailman-error-no-mail = Servern tillhandahåller inte e-post
mailman-error-no-drafts = Kontot saknar mappen Utkast
mailman-error-no-sent = Kontot saknar mappen Skickat
mailman-error-folder-gone = Mappen finns inte längre
mailman-error-folder-missing = Den mappen finns inte längre
mailman-error-other-account = Mappen tillhör ett annat konto
mailman-error-message-gone = Meddelandet finns inte längre
mailman-error-this-message-gone = Det här meddelandet finns inte längre
mailman-error-message-unreadable = Meddelandet går inte att läsa
mailman-error-message-not-arrived = Meddelandet har inte kommit fram ännu
mailman-error-attachment-gone = Bilagan finns inte längre
mailman-error-not-email = Filen är inte ett e-postmeddelande
mailman-error-draft-gone = Utkastet finns inte längre
mailman-error-draft-not-arrived = Utkastet har inte kommit fram ännu
mailman-error-draft-unreadable = Utkastet går inte att läsa
mailman-error-unknown-view = Okänd vy
mailman-error-no-folder = { $role ->
    [inbox] Kontot saknar inkorg
    [sent] Kontot saknar mappen Skickat
    [drafts] Kontot saknar mappen Utkast
    [archive] Kontot saknar en arkivmapp
    [all] Kontot saknar mappen Alla meddelanden
    [trash] Kontot saknar en papperskorg
   *[junk] Kontot saknar en skräppostmapp
}
mailman-error-no-recipients = Lägg till en mottagare
mailman-error-no-address = Kontot saknar en avsändaradress
mailman-error-pick-address = Välj adressen att skicka från
mailman-error-address-not-allowed = Det går inte att skicka från den adressen med det här kontot
mailman-error-own-addresses-only = Kontot kan bara skicka från sina egna adresser
mailman-error-no-unsubscribe = Avsändaren erbjuder inget sätt att avsluta prenumerationen
mailman-error-unsubscribe-failed = Det gick inte att avsluta prenumerationen: { $error }
mailman-error-refused = Servern nekade
mailman-error-refused-it = Servern nekade begäran
mailman-error-change-refused = Servern nekade ändringen
mailman-error-address-refused = Servern nekade adressen
mailman-error-address-not-kept = Servern behöll inte adressen
mailman-error-message-not-kept = Servern behöll inte meddelandet
mailman-error-message-not-returned = Servern returnerade inte meddelandet
mailman-error-no-answer = Servern svarade inte
mailman-error-no-changes = Servern angav inte vad som ändrades
mailman-error-folder-not-listed = Servern listade inte den här mappen
mailman-error-push-no-host = Push-adressen saknar värd
mailman-error-push-no-port = Push-adressen saknar port
mailman-error-stream-closed = Servern stängde händelseströmmen
mailman-error-stream-silent = Händelseströmmen gav inga fler händelser
mailman-error-refused-status = Servern avvisade begäran ({ $status })
mailman-error-push-refused = Servern avvisade push-anslutningen ({ $code })
mailman-error-push-scheme = Push över { $scheme } stöds inte
mailman-error-draft-not-uploaded = Utkastet finns bara på den här datorn: { $error }
mailman-error-copy-not-saved = Skickat, men en kopia kunde inte sparas i Skickat: { $error }
mailman-error-move-failed = { $count ->
    [1] Det gick inte att flytta ett meddelande: { $error }
    [one] Det gick inte att flytta ett meddelande: { $error }
   *[other] Det gick inte att flytta { $count } meddelanden: { $error }
}
mailman-error-delete-failed = { $count ->
    [1] Det gick inte att ta bort ett meddelande: { $error }
    [one] Det gick inte att ta bort ett meddelande: { $error }
   *[other] Det gick inte att ta bort { $count } meddelanden: { $error }
}
