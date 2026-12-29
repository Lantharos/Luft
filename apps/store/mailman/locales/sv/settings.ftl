mailman-settings-title = Inställningar
mailman-settings-done = Klar
mailman-settings-accounts = Konton
mailman-settings-add-account = Lägg till ett konto…
mailman-settings-add-account-description = Gmail, Fastmail, iCloud eller valfri IMAP- eller JMAP-server
mailman-settings-inbox = Inkorg
mailman-settings-screener = Avsändargranskning
mailman-settings-screener-description = Nya avsändare får vänta tills du släpper in dem
mailman-settings-bundles = Grupper
mailman-settings-bundles-description = Nyhetsbrev, kvitton och uppdateringar sammanfattas ovanför inkorgen
mailman-settings-writing = Skrivning
mailman-settings-undo = Tid för att ångra sändning
mailman-settings-seconds = { $seconds } s
mailman-settings-reading = Läsning
mailman-settings-dark-mail = Mörklägg ljusa meddelanden
mailman-settings-dark-mail-description = Även formgivna nyhetsbrev följer det mörka temat
mailman-settings-notifications = Notiser
mailman-settings-notifications-description = För ny e-post från personer du känner
mailman-settings-templates = Mallar
mailman-settings-delete-template = Ta bort { $name }
mailman-account-name = Kontonamn
mailman-account-google = Inloggad med Google
mailman-account-imap = IMAP och SMTP
mailman-account-remove = Ta bort konto
mailman-account-remove-title = Ta bort { $email }?
mailman-account-remove-description = Kontots e-post tas bort från den här datorn och finns kvar hos din e-postleverantör.
mailman-account-removed = { $email } har tagits bort från Mailman
mailman-identities = Adresser du skickar från
mailman-identities-default = Används som standard
mailman-identities-add = Lägg till en adress…
mailman-identity-add-title = Lägg till en adress
mailman-identity-name = Namn
mailman-identity-address = Adress
mailman-identity-reply-to = Svar skickas till
mailman-identity-reply-to-placeholder = Samma adress
mailman-identity-signature = Signatur
mailman-identity-signature-placeholder = Läggs till sist i meddelanden som skickas från den här adressen
mailman-identity-preview = Så ser signaturen ut
mailman-identity-your-message = Ditt meddelande
mailman-identity-save = Spara
mailman-identity-cancel = Avbryt
mailman-identity-make-default = Skicka från den här adressen som standard
mailman-identity-remove = Ta bort
mailman-add-title = Lägg till ett konto
mailman-add-description = Mailman hittar rätt servrar automatiskt för de flesta leverantörer.
mailman-add-your-name = Ditt namn
mailman-add-name-placeholder = Ada Lovelace
mailman-add-email = E-postadress
mailman-add-email-placeholder = du@example.com
mailman-add-invalid-email = Ange din fullständiga e-postadress
mailman-add-password-missing = Ange lösenordet eller applösenordet för det här kontot
mailman-add-google = Webbläsaren öppnas så att du kan logga in med Google. Mailman ser aldrig ditt lösenord.
mailman-add-use-password = Använd ett applösenord i stället
mailman-add-password = Lösenord
mailman-add-password-placeholder = Lösenord eller applösenord
mailman-add-servers = Serverinställningar
mailman-add-protocol = Protokoll
mailman-add-imap = IMAP och SMTP
mailman-add-username = Användarnamn
mailman-add-session = Sessionsadress
mailman-add-back = Tillbaka
mailman-add-cancel = Avbryt
mailman-add-looking-up = Söker
mailman-add-waiting = Väntar på inloggning
mailman-add-connecting = Ansluter
mailman-add-continue = Fortsätt
mailman-add-continue-google = Fortsätt med Google
mailman-add-add = Lägg till konto
mailman-add-ready = Kontot { $email } är klart
mailman-add-unencrypted-title = Ansluta utan kryptering?
mailman-add-unencrypted-description = Ditt lösenord och dina meddelanden skulle nå { $server } i klartext och kunna läsas av alla längs nätverksvägen. Fortsätt bara med en server och ett nätverk som du litar på.
mailman-add-unencrypted-action = Anslut utan kryptering
mailman-server-title = { $kind ->
    [incoming] Inkommande
   *[outgoing] Utgående
}
mailman-server-host = { $kind ->
    [incoming] Server för inkommande e-post
   *[outgoing] Server för utgående e-post
}
mailman-server-port = { $kind ->
    [incoming] Port för inkommande e-post
   *[outgoing] Port för utgående e-post
}
mailman-server-security = { $kind ->
    [incoming] Säkerhet för inkommande e-post
   *[outgoing] Säkerhet för utgående e-post
}
mailman-server-unencrypted = Okrypterad
mailman-sign-in-title = Logga in igen
mailman-sign-in-cancel = Avbryt
mailman-sign-in = Logga in
mailman-sign-in-done = Inloggad på { $email }
