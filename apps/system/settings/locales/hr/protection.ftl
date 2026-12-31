## Shared buttons

settings-protection-cancel = Odustani
settings-protection-close = Zatvori
settings-protection-restart = Ponovno pokreni
settings-protection-remove = Ukloni
settings-protection-turn-on = Uključi
settings-protection-set-up = Postavi

## Privacy: screen lock

settings-privacy-screen-lock = Zaključavanje zaslona
settings-privacy-screen-off = Zaslon se isključuje
settings-privacy-screen-off-never = Nikad
settings-privacy-lock-when-off = Zaključaj zaslon kad se isključi
settings-privacy-lock-after = Zaključaj nakon
settings-privacy-lock-after-hint = Koliko čekati nakon što se zaslon isključi
settings-privacy-lock-immediately = Odmah

## Privacy: location, camera and microphone

settings-privacy-app-access = Pristup aplikacija
settings-privacy-location-services = Usluge lokacije
settings-privacy-location-services-hint = Omogućuje aplikacijama da utvrde gdje ste, za karte, vremensku prognozu i vremenske zone
settings-privacy-camera-allow = Dopusti aplikacijama upotrebu kamere
settings-privacy-microphone-allow = Dopusti aplikacijama upotrebu mikrofona

## Privacy: file history

settings-privacy-file-history = Povijest datoteka
settings-privacy-remember-files = Pamti nedavno korištene datoteke
settings-privacy-keep-history = Čuvaj povijest
settings-privacy-keep-forever = Zauvijek
settings-privacy-clear-history = Izbriši povijest
settings-privacy-clear = Izbriši
settings-privacy-clear-title = Izbrisati povijest datoteka?
settings-privacy-clear-description = Aplikacije više neće prikazivati datoteke koje ste nedavno otvorili. Datoteke ostaju gdje jesu.

## Privacy: trash and temporary files

settings-privacy-cleanup = Smeće i privremene datoteke
settings-privacy-empty-trash = Automatski isprazni smeće
settings-privacy-delete-temp = Automatski briši privremene datoteke
settings-privacy-delete-temp-hint = Vaše datoteke u privremenim mapama koje se u zadnje vrijeme nisu koristile
settings-privacy-delete-after = Izbriši nakon

## Security: summary at the top of the page

settings-security-protections = Zaštite
settings-security-protected = Vaš je uređaj zaštićen
settings-security-could-be-safer = Vaš uređaj mogao bi biti sigurniji
settings-security-not-encrypted-description = Njegov disk nije šifriran, pa svatko tko ga izvadi može čitati vaše datoteke.
settings-security-firmware-ready-description = Ažuriranja firmvera za vaš hardver spremna su u odjeljku Ažuriranja.
settings-security-encrypted-secure-boot = Vaš je disk šifriran, a Secure Boot provjerava kako se računalo pokreće.
settings-security-encrypted = Vaš je disk šifriran.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Samo pouzdani softver može pokrenuti ovo računalo
settings-security-chip = Sigurnosni čip
settings-security-chip-description = Čuva ključeve i provjerava kako se ovo računalo pokrenulo
settings-firmware-updates-ready = Ažuriranja firmvera su spremna
settings-firmware-updates-count = { $count ->
    [one] { $count } ažuriranje za vaš hardver u odjeljku Ažuriranja
    [few] { $count } ažuriranja za vaš hardver u odjeljku Ažuriranja
   *[other] { $count } ažuriranja za vaš hardver u odjeljku Ažuriranja
}

## Security: signed startup

settings-security-signed-startup = Potpisano pokretanje
settings-security-signed-startup-on = Izbornik pokretanja i sustav potpisani su za ovo računalo
settings-security-signed-startup-purpose = Dopušta pokretanje samo softvera potpisanog za ovo računalo
settings-security-signed-startup-restart = Počinje se koristiti nakon ponovnog pokretanja
settings-security-try-again = Pokušaj ponovno

## Security: games with anti-cheat

settings-security-anti-cheat = Igre sa zaštitom od varanja
settings-security-anti-cheat-ready = Spremno za igre sa zaštitom od varanja
settings-security-anti-cheat-removing = Uklonite ostale ključeve na plavom zaslonu pri ponovnom pokretanju
settings-security-anti-cheat-luft-key = Epic još mora dodati Luftov ključ na svoj popis
settings-security-anti-cheat-ready-description = Igre mogu provjeriti kako se ovo računalo pokrenulo

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Uklonite ključeve pri ponovnom pokretanju
settings-security-key-steps-remove-description = Nakon ponovnog pokretanja plavi zaslon pita želite li ukloniti ključeve. Čeka samo 10 sekundi, stoga pritisnite bilo koju tipku čim se pojavi.
settings-security-key-enter = Enter
settings-security-key-code = Kôd { $code }
settings-security-key-steps-remove-missed = Ako ga propustite, računalo se pokreće kao i obično i možete pokušati ponovno ovdje.
settings-security-later = Kasnije
settings-security-restart-now = Ponovno pokreni sada

## Security: hardware security level

settings-security-hardware = Sigurnost hardvera
settings-security-hardware-level-0 = Vaš hardver ima malo zaštita koje bi mogao imati
settings-security-hardware-level-1 = Vaš hardver ima osnovne zaštite
settings-security-hardware-level-2 = Vaš hardver ima važne zaštite
settings-security-hardware-level-3 = Vaš hardver je dobro zaštićen
settings-security-hardware-level-4 = Vaš hardver štiti sam sebe dok radi
settings-security-hardware-level-5 = Vaš hardver štiti sam sebe i može to dokazati
settings-security-hardware-description = { $summary }, razina { $level } od { $highest }.
settings-security-hardware-next = Za sljedeću razinu
settings-security-hardware-highest = Ovo je najviša moguća razina.
settings-security-hardware-inactive = Trenutačno nije aktivno
settings-security-hardware-fix-maker = { $count ->
    [one] Ovu zaštitu može dodati samo proizvođač vašeg računala, obično ažuriranjem firmvera:
    [few] Ove zaštite može dodati samo proizvođač vašeg računala, obično ažuriranjem firmvera:
   *[other] Ove zaštite može dodati samo proizvođač vašeg računala, obično ažuriranjem firmvera:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Ova se zaštita može uključiti u postavkama firmvera vašeg računala:
    [few] Ove se zaštite mogu uključiti u postavkama firmvera vašeg računala:
   *[other] Ove se zaštite mogu uključiti u postavkama firmvera vašeg računala:
}
settings-security-hardware-fix-system = { $count ->
    [one] Ova zaštita ovisi o tome kako je sustav postavljen:
    [few] Ove zaštite ovise o tome kako je sustav postavljen:
   *[other] Ove zaštite ovise o tome kako je sustav postavljen:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Ova zaštita nije dostupna na ovom računalu:
    [few] Ove zaštite nisu dostupne na ovom računalu:
   *[other] Ove zaštite nisu dostupne na ovom računalu:
}

## Device encryption

settings-encryption = Šifriranje uređaja
settings-encryption-not-encrypted = Isključeno
settings-encryption-starts-differently = Ovo se računalo sada pokreće drukčije

## Device encryption: other drives

settings-encryption-drives = Ostali pogoni
settings-encryption-drives-hint = Šifrirajte ostale pogone i USB memorije u aplikaciji Diskovi
settings-encryption-drive-encrypting = Šifriranje pogona, gotovo: { $percent }
settings-encryption-drive-encrypting-paused = Šifriranje pogona, pauzirano na { $percent }
settings-encryption-drive-decrypting = Dešifriranje pogona, gotovo: { $percent }
settings-encryption-drive-decrypting-paused = Dešifriranje pogona, pauzirano na { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } šifrirani pogon otključava se s ovim računalom
    [few] { $count } šifrirana pogona otključavaju se s ovim računalom
   *[other] { $count } šifriranih pogona otključava se s ovim računalom
}

## Passwords and keys (the keyring)

settings-passwords-title = Lozinke i ključevi
settings-passwords-not-running = Vaš skup ključeva nije pokrenut
settings-passwords-locked = Zaključano
settings-passwords-contents = { $count ->
    [0] Još ništa nije spremljeno
    [one] { $count } lozinka ili ključ
    [few] { $count } lozinke i ključa
   *[other] { $count } lozinki i ključeva
}
settings-passwords-protected-chip = Zaštićeno vašom lozinkom i sigurnosnim čipom
settings-passwords-protected = Zaštićeno vašom lozinkom
settings-passwords-unlock = Otključaj
settings-passwords-lock = Zaključaj
settings-passwords-seal-title = Zapečati sigurnosnim čipom
settings-passwords-seal-description = Njihove se kopije ne mogu otvoriti na drugom računalu
settings-passwords-seal = Zapečati
settings-passwords-fingerprint-on = Otključava se vašim otiskom prsta
settings-passwords-fingerprint-on-description = Prijava otiskom prsta otključava i vaše lozinke
settings-passwords-fingerprint = Otključavanje otiskom prsta
settings-passwords-fingerprint-description = Najprije dodajte otisak prsta u odjeljku Korisnici
settings-passwords-pin = Traži PIN nakon otiska prsta
settings-passwords-pin-locked = Otključajte skup ključeva da biste ovo promijenili
settings-passwords-pin-description = Kako ih otisak prsta ne bi mogao sam otključati
settings-passwords-lock-with-screen = Zaključavaj sa zaslonom
settings-passwords-apps = Prijave i aktivnost aplikacija
settings-passwords-apps-locked = Otključajte skup ključeva da biste ih vidjeli
settings-passwords-apps-description = Što aplikacije ovdje čuvaju i kad su to koristile
settings-passwords-apps-allowed = Koje aplikacije smiju koristiti vaše lozinke
settings-passwords-apps-allowed-hint = Postavlja se u odjeljku Aplikacije

## Passwords and keys: apps with access

settings-passwords-stores = Prijave aplikacija
settings-passwords-stores-count = { $count ->
    [one] { $count } spremljena prijava
    [few] { $count } spremljene prijave
   *[other] { $count } spremljenih prijava
}
settings-passwords-forget = Zaboravi
settings-passwords-forget-title = Zaboraviti što je spremila aplikacija { $app }?
settings-passwords-forget-description = Aplikacija { $app } gubi prijave koje je ovdje čuvala, pa ćete se možda morati ponovno prijaviti u nju.

## Passwords and keys: recent access

settings-passwords-history = Nedavni pristup
settings-passwords-history-read = Aplikacija { $app } upotrijebila je „{ $item }“
settings-passwords-history-read-unnamed = Aplikacija { $app } upotrijebila je spremljenu lozinku
settings-passwords-history-saved = Aplikacija { $app } spremila je „{ $item }“
settings-passwords-history-saved-unnamed = Aplikacija { $app } spremila je lozinku
settings-passwords-history-deleted = Aplikacija { $app } izbrisala je „{ $item }“
settings-passwords-history-deleted-unnamed = Aplikacija { $app } izbrisala je spremljenu lozinku
settings-passwords-history-denied = Aplikaciji { $app } nije dopuštena upotreba stavke „{ $item }“
settings-passwords-history-denied-unnamed = Aplikaciji { $app } nije dopuštena upotreba spremljene lozinke
settings-passwords-history-signed = Aplikacija { $app } potpisala je pomoću stavke „{ $item }“
settings-passwords-history-signed-unnamed = Aplikacija { $app } potpisala je pomoću spremljene lozinke
settings-passwords-history-clear = Izbriši povijest
settings-passwords-history-clear-button = Izbriši
settings-passwords-history-clear-title = Izbrisati nedavni pristup?
settings-passwords-history-clear-confirm = Popis aplikacija koje su koristile vaš skup ključeva i vremena kada su to učinile briše se. Vaše spremljene lozinke i ključevi ostaju nepromijenjeni.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH ključevi
settings-passwords-ssh-unnamed = Ključ bez naziva
settings-passwords-ssh-in-chip = Čuva se u sigurnosnom čipu
settings-passwords-ssh-added = Dodano { $when }
settings-passwords-ssh-confirm = Pitaj prije svake upotrebe
settings-passwords-ssh-confirm-label = Pitaj prije svake upotrebe ključa { $name }
settings-passwords-ssh-add-row = Dodaj ključ
settings-passwords-ssh-remove-title = Ukloniti „{ $name }“?
settings-passwords-ssh-remove-chip = Postoji samo u sigurnosnom čipu ovog računala, pa nestaje zauvijek. Poslužitelji koji prihvaćaju samo ovaj ključ više vas neće pustiti s njim.
settings-passwords-ssh-remove-description = Poslužitelji koji prihvaćaju samo ovaj ključ više vas neće pustiti s njim. Ovo se ne može poništiti.
settings-passwords-ssh-add-title = Dodajte SSH ključ
settings-passwords-ssh-add-description = Na ovom se računalu izrađuje novi ključ. Kopirajte njegov javni ključ na poslužitelje na koje se želite prijavljivati.
settings-passwords-ssh-name = Naziv
settings-passwords-ssh-name-placeholder = Primjerice, poslovno prijenosno računalo
settings-passwords-ssh-chip = Čuvaj u sigurnosnom čipu
settings-passwords-ssh-chip-description = Nikad se ne može kopirati s ovog računala, čak ni vi to ne možete
settings-passwords-ssh-chip-unsupported = Sigurnosni čip ovog računala ne može čuvati SSH ključeve
settings-passwords-ssh-add = Dodaj ključ
