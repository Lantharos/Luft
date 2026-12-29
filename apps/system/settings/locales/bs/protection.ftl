## Shared buttons

settings-protection-cancel = Otkaži
settings-protection-close = Zatvori
settings-protection-restart = Ponovo pokreni
settings-protection-remove = Ukloni
settings-protection-turn-on = Uključi
settings-protection-set-up = Postavi

## Privacy: screen lock

settings-privacy-screen-lock = Zaključavanje ekrana
settings-privacy-screen-off = Ekran se isključuje
settings-privacy-screen-off-never = Nikad
settings-privacy-lock-when-off = Zaključaj ekran kad se isključi
settings-privacy-lock-after = Zaključaj nakon
settings-privacy-lock-after-hint = Koliko čekati nakon što se ekran isključi
settings-privacy-lock-immediately = Odmah

## Privacy: location, camera and microphone

settings-privacy-app-access = Pristup aplikacija
settings-privacy-location-services = Usluge lokacije
settings-privacy-location-services-hint = Omogućava aplikacijama da saznaju gdje se nalazite, za mape, vremensku prognozu i vremenske zone
settings-privacy-camera-allow = Dozvoli aplikacijama da koriste kameru
settings-privacy-microphone-allow = Dozvoli aplikacijama da koriste mikrofon

## Privacy: file history

settings-privacy-file-history = Historija fajlova
settings-privacy-remember-files = Pamti nedavno korištene fajlove
settings-privacy-keep-history = Čuvaj historiju
settings-privacy-keep-forever = Zauvijek
settings-privacy-clear-history = Obriši historiju
settings-privacy-clear = Obriši
settings-privacy-clear-title = Obrisati historiju fajlova?
settings-privacy-clear-description = Aplikacije više neće prikazivati fajlove koje ste nedavno otvarali. Fajlovi ostaju tamo gdje jesu.

## Privacy: trash and temporary files

settings-privacy-cleanup = Smeće i privremeni fajlovi
settings-privacy-empty-trash = Automatski isprazni smeće
settings-privacy-delete-temp = Automatski briši privremene fajlove
settings-privacy-delete-temp-hint = Vaši fajlovi u privremenim folderima koje ništa nije nedavno koristilo
settings-privacy-delete-after = Izbriši nakon

## Security: summary at the top of the page

settings-security-protections = Zaštite
settings-security-protected = Vaš uređaj je zaštićen
settings-security-could-be-safer = Vaš uređaj bi mogao biti sigurniji
settings-security-not-encrypted-description = Njegov disk nije šifriran, pa svako ko ga izvadi može čitati vaše datoteke.
settings-security-firmware-ready-description = Ažuriranja firmvera za vaš hardver čekaju u odjeljku Ažuriranja.
settings-security-encrypted-secure-boot = Vaš disk je šifriran, a Secure Boot provjerava kako se pokreće.
settings-security-encrypted = Vaš disk je šifriran.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Samo pouzdani softver može pokrenuti ovaj računar
settings-security-chip = Sigurnosni čip
settings-security-chip-description = Čuva ključeve i provjerava kako se računar pokrenuo
settings-firmware-updates-ready = Ažuriranja firmvera su spremna
settings-firmware-updates-count = { $count ->
    [one] { $count } ažuriranje za vaš hardver u odjeljku Ažuriranja
    [few] { $count } ažuriranja za vaš hardver u odjeljku Ažuriranja
   *[other] { $count } ažuriranja za vaš hardver u odjeljku Ažuriranja
}

## Security: signed startup

settings-security-signed-startup = Potpisano pokretanje
settings-security-signed-startup-on = Meni za pokretanje i sistem su potpisani za ovaj računar
settings-security-signed-startup-purpose = Dozvoljava pokretanje samo softvera potpisanog za ovaj računar
settings-security-signed-startup-restart = Počinje se koristiti nakon ponovnog pokretanja
settings-security-try-again = Pokušaj ponovo

## Security: games with anti-cheat

settings-security-anti-cheat = Igre sa zaštitom od varanja
settings-security-anti-cheat-ready = Spremno za igre sa zaštitom od varanja
settings-security-anti-cheat-removing = Uklonite ostale ključeve na plavom ekranu pri ponovnom pokretanju
settings-security-anti-cheat-luft-key = Epic još treba dodati Luftov ključ na svoju listu
settings-security-anti-cheat-ready-description = Igre mogu provjeriti kako se ovaj računar pokrenuo

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Uklonite ključeve pri ponovnom pokretanju
settings-security-key-steps-remove-description = Nakon ponovnog pokretanja, plavi ekran pita o uklanjanju ključeva. Čeka samo 10 sekundi, zato pritisnite bilo koju tipku čim se pojavi.
settings-security-key-enter = Enter
settings-security-key-code = Kôd { $code }
settings-security-key-steps-remove-missed = Ako to propustite, računar se pokreće kao i obično i ovdje možete pokušati ponovo.
settings-security-later = Kasnije
settings-security-restart-now = Ponovo pokreni sada

## Security: hardware security level

settings-security-hardware = Sigurnost hardvera
settings-security-hardware-level-0 = Vaš hardver ima malo zaštita koje bi mogao imati
settings-security-hardware-level-1 = Vaš hardver ima osnovne zaštite
settings-security-hardware-level-2 = Vaš hardver ima važne zaštite
settings-security-hardware-level-3 = Vaš hardver je dobro zaštićen
settings-security-hardware-level-4 = Vaš hardver se štiti dok radi
settings-security-hardware-level-5 = Vaš hardver se štiti i može to dokazati
settings-security-hardware-description = { $summary }, nivo { $level } od { $highest }.
settings-security-hardware-next = Za sljedeći nivo
settings-security-hardware-highest = Ovo je najviši mogući nivo.
settings-security-hardware-inactive = Trenutno nije aktivno
settings-security-hardware-fix-maker = { $count ->
    [one] Ovo može dodati samo proizvođač vašeg računara, obično ažuriranjem firmvera:
   *[other] Ovo može dodati samo proizvođač vašeg računara, obično ažuriranjem firmvera:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Ovo se može uključiti u postavkama firmvera vašeg računara:
   *[other] Ovo se može uključiti u postavkama firmvera vašeg računara:
}
settings-security-hardware-fix-system = { $count ->
    [one] Ovo zavisi od toga kako je sistem postavljen:
   *[other] Ovo zavisi od toga kako je sistem postavljen:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Ovo nije dostupno na ovom računaru:
   *[other] Ovo nije dostupno na ovom računaru:
}

## Device encryption

settings-encryption = Šifriranje uređaja
settings-encryption-not-encrypted = Isključeno
settings-encryption-starts-differently = Ovaj računar se sada drugačije pokreće

## Device encryption: other drives

settings-encryption-drives = Ostali diskovi
settings-encryption-drives-hint = Šifrirajte ostale diskove i USB fleševe u aplikaciji Diskovi
settings-encryption-drive-encrypting = Šifriranje diska, završeno { $percent }
settings-encryption-drive-encrypting-paused = Šifriranje diska, pauzirano na { $percent }
settings-encryption-drive-decrypting = Dešifriranje diska, završeno { $percent }
settings-encryption-drive-decrypting-paused = Dešifriranje diska, pauzirano na { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } šifrirani disk se otključava s ovim računarom
    [few] { $count } šifrirana diska se otključavaju s ovim računarom
   *[other] { $count } šifriranih diskova se otključava s ovim računarom
}

## Passwords and keys (the keyring)

settings-passwords-title = Lozinke i ključevi
settings-passwords-not-running = Privjesak ključeva nije pokrenut
settings-passwords-locked = Zaključano
settings-passwords-contents = { $count ->
    [0] Još ništa nije sačuvano
    [one] { $count } lozinka ili ključ
    [few] { $count } lozinke i ključa
   *[other] { $count } lozinki i ključeva
}
settings-passwords-protected-chip = Zaštićeno vašom lozinkom i sigurnosnim čipom
settings-passwords-protected = Zaštićeno vašom lozinkom
settings-passwords-unlock = Otključaj
settings-passwords-lock = Zaključaj
settings-passwords-seal-title = Zapečati sigurnosnim čipom
settings-passwords-seal-description = Njihove kopije se ne mogu otvoriti na drugom računaru
settings-passwords-seal = Zapečati
settings-passwords-fingerprint-on = Otključava se vašim otiskom prsta
settings-passwords-fingerprint-on-description = Prijava otiskom otključava i vaše lozinke
settings-passwords-fingerprint = Otključavaj otiskom prsta
settings-passwords-fingerprint-description = Prvo dodajte otisak prsta u odjeljku Korisnici
settings-passwords-pin = Traži PIN nakon otiska prsta
settings-passwords-pin-locked = Otključajte privjesak ključeva da ovo promijenite
settings-passwords-pin-description = Da ih sam otisak prsta ne može otključati
settings-passwords-lock-with-screen = Zaključaj zajedno s ekranom
settings-passwords-apps = Prijave i aktivnost aplikacija
settings-passwords-apps-locked = Otključajte privjesak ključeva da ih vidite
settings-passwords-apps-description = Šta aplikacije ovdje čuvaju i kad su to koristile
settings-passwords-apps-allowed = Koje aplikacije smiju koristiti vaše lozinke
settings-passwords-apps-allowed-hint = Podešava se u odjeljku Aplikacije

## Passwords and keys: apps with access

settings-passwords-stores = Prijave aplikacija
settings-passwords-stores-count = { $count ->
    [one] { $count } sačuvana prijava
    [few] { $count } sačuvane prijave
   *[other] { $count } sačuvanih prijava
}
settings-passwords-forget = Zaboravi
settings-passwords-forget-title = Zaboraviti šta je sačuvala aplikacija { $app }?
settings-passwords-forget-description = Aplikacija { $app } gubi prijave koje je ovdje čuvala, pa ćete se možda morati ponovo prijaviti u nju.

## Passwords and keys: recent access

settings-passwords-history = Nedavni pristup
settings-passwords-history-read = Aplikacija { $app } je koristila „{ $item }“
settings-passwords-history-read-unnamed = Aplikacija { $app } je koristila sačuvanu lozinku
settings-passwords-history-saved = Aplikacija { $app } je sačuvala „{ $item }“
settings-passwords-history-saved-unnamed = Aplikacija { $app } je sačuvala lozinku
settings-passwords-history-deleted = Aplikacija { $app } je izbrisala „{ $item }“
settings-passwords-history-deleted-unnamed = Aplikacija { $app } je izbrisala sačuvanu lozinku
settings-passwords-history-denied = Aplikacija { $app } nije smjela koristiti „{ $item }“
settings-passwords-history-denied-unnamed = Aplikacija { $app } nije smjela koristiti sačuvanu lozinku
settings-passwords-history-signed = Aplikacija { $app } je potpisala s „{ $item }“
settings-passwords-history-signed-unnamed = Aplikacija { $app } je potpisala sačuvanom lozinkom
settings-passwords-history-clear = Obriši historiju
settings-passwords-history-clear-button = Obriši
settings-passwords-history-clear-title = Obrisati nedavni pristup?
settings-passwords-history-clear-confirm = Briše se lista koja pokazuje koje su aplikacije i kada koristile privjesak ključeva. Vaše sačuvane lozinke i ključevi ostaju kakvi jesu.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH ključevi
settings-passwords-ssh-unnamed = Neimenovani ključ
settings-passwords-ssh-in-chip = Čuva se u sigurnosnom čipu
settings-passwords-ssh-added = Dodano { $when }
settings-passwords-ssh-confirm = Pitaj prije svake upotrebe
settings-passwords-ssh-confirm-label = Pitaj prije svake upotrebe ključa { $name }
settings-passwords-ssh-add-row = Dodaj ključ
settings-passwords-ssh-remove-title = Ukloniti „{ $name }“?
settings-passwords-ssh-remove-chip = Postoji samo u sigurnosnom čipu ovog računara, pa nestaje zauvijek. Serveri koji prihvataju samo ovaj ključ više vas neće pustiti s njim.
settings-passwords-ssh-remove-description = Serveri koji prihvataju samo ovaj ključ više vas neće pustiti s njim. Ovo se ne može poništiti.
settings-passwords-ssh-add-title = Dodajte SSH ključ
settings-passwords-ssh-add-description = Novi ključ se pravi na ovom računaru. Kopirajte njegov javni ključ na servere na koje se želite prijavljivati.
settings-passwords-ssh-name = Naziv
settings-passwords-ssh-name-placeholder = Na primjer, poslovni laptop
settings-passwords-ssh-chip = Čuvaj ga u sigurnosnom čipu
settings-passwords-ssh-chip-description = Nikad se ne može kopirati s ovog računara, čak ni vi to ne možete
settings-passwords-ssh-chip-unsupported = Sigurnosni čip ovog računara ne može čuvati SSH ključeve
settings-passwords-ssh-add = Dodaj ključ
