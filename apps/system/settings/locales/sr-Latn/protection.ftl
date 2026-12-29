## Shared buttons

settings-protection-cancel = Otkaži
settings-protection-close = Zatvori
settings-protection-restart = Ponovo pokreni
settings-protection-remove = Ukloni
settings-protection-turn-on = Uključi
settings-protection-set-up = Podesi

## Privacy: screen lock

settings-privacy-screen-lock = Zaključavanje ekrana
settings-privacy-screen-off = Ekran se isključuje
settings-privacy-screen-off-never = Nikad
settings-privacy-lock-when-off = Zaključaj ekran kad se isključi
settings-privacy-lock-after = Zaključaj posle
settings-privacy-lock-after-hint = Koliko da se čeka kad se ekran isključi
settings-privacy-lock-immediately = Odmah

## Privacy: location, camera and microphone

settings-privacy-app-access = Pristup aplikacija
settings-privacy-location-services = Usluge lokacije
settings-privacy-location-services-hint = Omogućava aplikacijama da utvrde gde ste, za mape, vremensku prognozu i vremenske zone
settings-privacy-camera-allow = Dozvoli aplikacijama da koriste kameru
settings-privacy-microphone-allow = Dozvoli aplikacijama da koriste mikrofon

## Privacy: file history

settings-privacy-file-history = Istorija datoteka
settings-privacy-remember-files = Pamti nedavno korišćene datoteke
settings-privacy-keep-history = Čuvaj istoriju
settings-privacy-keep-forever = Zauvek
settings-privacy-clear-history = Obriši istoriju
settings-privacy-clear = Obriši
settings-privacy-clear-title = Obrisati istoriju datoteka?
settings-privacy-clear-description = Aplikacije više neće prikazivati datoteke koje ste nedavno otvarali. Same datoteke ostaju gde jesu.

## Privacy: trash and temporary files

settings-privacy-cleanup = Smeće i privremene datoteke
settings-privacy-empty-trash = Automatski isprazni smeće
settings-privacy-delete-temp = Automatski briši privremene datoteke
settings-privacy-delete-temp-hint = Vaše datoteke u privremenim fasciklama koje ništa nije skoro koristilo
settings-privacy-delete-after = Izbriši posle

## Security: summary at the top of the page

settings-security-protections = Zaštite
settings-security-protected = Vaš uređaj je zaštićen
settings-security-could-be-safer = Vaš uređaj može biti bezbedniji
settings-security-not-encrypted-description = Njegov disk nije šifrovan, pa svako ko ga izvadi može da čita vaše datoteke.
settings-security-firmware-ready-description = Ažuriranja firmvera za vaš hardver spremna su u odeljku Ažuriranja.
settings-security-encrypted-secure-boot = Vaš disk je šifrovan, a Secure Boot proverava kako se računar pokreće.
settings-security-encrypted = Vaš disk je šifrovan.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Samo pouzdani softver može da pokrene ovaj računar
settings-security-chip = Bezbednosni čip
settings-security-chip-description = Čuva ključeve i proverava kako se ovaj računar pokrenuo
settings-firmware-updates-ready = Ažuriranja firmvera su spremna
settings-firmware-updates-count = { $count ->
    [one] { $count } ažuriranje za vaš hardver u odeljku Ažuriranja
    [few] { $count } ažuriranja za vaš hardver u odeljku Ažuriranja
   *[other] { $count } ažuriranja za vaš hardver u odeljku Ažuriranja
}

## Security: signed startup

settings-security-signed-startup = Potpisano pokretanje
settings-security-signed-startup-on = Meni za pokretanje i sistem su potpisani za ovaj računar
settings-security-signed-startup-purpose = Dozvoljava pokretanje samo softveru potpisanom za ovaj računar
settings-security-signed-startup-restart = Počinje da se koristi posle ponovnog pokretanja
settings-security-try-again = Pokušaj ponovo

## Security: games with anti-cheat

settings-security-anti-cheat = Igre sa zaštitom od varanja
settings-security-anti-cheat-ready = Spremno za igre sa zaštitom od varanja
settings-security-anti-cheat-removing = Uklonite ostale ključeve na plavom ekranu pri ponovnom pokretanju
settings-security-anti-cheat-luft-key = Epic još treba da doda ključ sistema Luft na svoju listu
settings-security-anti-cheat-ready-description = Igre mogu da provere kako se ovaj računar pokrenuo

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Uklonite ključeve pri ponovnom pokretanju
settings-security-key-steps-remove-description = Posle ponovnog pokretanja pojaviće se plavi ekran koji pita za uklanjanje ključeva. Čeka samo 10 sekundi, pa pritisnite bilo koji taster čim se pojavi.
settings-security-key-enter = Enter
settings-security-key-code = Kod { $code }
settings-security-key-steps-remove-missed = Ako ga propustite, računar se pokreće kao i obično i možete ponovo da pokušate ovde.
settings-security-later = Kasnije
settings-security-restart-now = Ponovo pokreni sada

## Security: hardware security level

settings-security-hardware = Bezbednost hardvera
settings-security-hardware-level-0 = Vaš hardver ima malo zaštita koje bi mogao da ima
settings-security-hardware-level-1 = Vaš hardver ima osnovne zaštite
settings-security-hardware-level-2 = Vaš hardver ima važne zaštite
settings-security-hardware-level-3 = Vaš hardver je dobro zaštićen
settings-security-hardware-level-4 = Vaš hardver štiti sam sebe dok radi
settings-security-hardware-level-5 = Vaš hardver štiti sam sebe i može to da dokaže
settings-security-hardware-description = { $summary }, nivo { $level } od { $highest }.
settings-security-hardware-next = Za sledeći nivo
settings-security-hardware-highest = Ovo je najviši nivo koji postoji.
settings-security-hardware-inactive = Trenutno nije aktivno
settings-security-hardware-fix-maker = { $count ->
    [one] Ovo može da doda samo proizvođač vašeg računara, obično ažuriranjem firmvera:
   *[other] Ovo može da doda samo proizvođač vašeg računara, obično ažuriranjem firmvera:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Ovo može da se uključi u podešavanjima firmvera vašeg računara:
   *[other] Ovo može da se uključi u podešavanjima firmvera vašeg računara:
}
settings-security-hardware-fix-system = { $count ->
    [one] Ovo zavisi od toga kako je sistem podešen:
   *[other] Ovo zavisi od toga kako je sistem podešen:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Ovo nije dostupno na ovom računaru:
   *[other] Ovo nije dostupno na ovom računaru:
}

## Device encryption

settings-encryption = Šifrovanje uređaja
settings-encryption-not-encrypted = Isključeno
settings-encryption-starts-differently = Ovaj računar se sada drugačije pokreće

## Device encryption: other drives

settings-encryption-drives = Ostali diskovi
settings-encryption-drives-hint = Šifrujte ostale diskove i USB fleš memorije u aplikaciji Diskovi
settings-encryption-drive-encrypting = Disk se šifruje, gotovo { $percent }
settings-encryption-drive-encrypting-paused = Disk se šifruje, pauzirano na { $percent }
settings-encryption-drive-decrypting = Disk se dešifruje, gotovo { $percent }
settings-encryption-drive-decrypting-paused = Disk se dešifruje, pauzirano na { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } šifrovani disk se otključava sa ovim računarom
    [few] { $count } šifrovana diska se otključavaju sa ovim računarom
   *[other] { $count } šifrovanih diskova se otključava sa ovim računarom
}

## Passwords and keys (the keyring)

settings-passwords-title = Lozinke i ključevi
settings-passwords-not-running = Privezak ključeva nije pokrenut
settings-passwords-locked = Zaključano
settings-passwords-contents = { $count ->
    [0] Još ništa nije sačuvano
    [one] { $count } sačuvana stavka
    [few] { $count } sačuvane stavke
   *[other] { $count } sačuvanih stavki
}
settings-passwords-protected-chip = Zaštićeno vašom lozinkom i bezbednosnim čipom
settings-passwords-protected = Zaštićeno vašom lozinkom
settings-passwords-unlock = Otključaj
settings-passwords-lock = Zaključaj
settings-passwords-seal-title = Zapečati bezbednosnim čipom
settings-passwords-seal-description = Njihove kopije ne mogu da se otvore na drugom računaru
settings-passwords-seal = Zapečati
settings-passwords-fingerprint-on = Otključava se vašim otiskom prsta
settings-passwords-fingerprint-on-description = Prijava otiskom prsta otključava i vaše lozinke
settings-passwords-fingerprint = Otključavanje otiskom prsta
settings-passwords-fingerprint-description = Prvo dodajte otisak prsta u odeljku Korisnici
settings-passwords-pin = Traži PIN posle otiska prsta
settings-passwords-pin-locked = Otključajte privezak ključeva da biste ovo promenili
settings-passwords-pin-description = Da ih sam otisak prsta ne bi mogao otključati
settings-passwords-lock-with-screen = Zaključavaj zajedno sa ekranom
settings-passwords-apps = Prijave i aktivnost aplikacija
settings-passwords-apps-locked = Otključajte privezak ključeva da biste ih videli
settings-passwords-apps-description = Šta aplikacije ovde čuvaju i kada su to koristile
settings-passwords-apps-allowed = Koje aplikacije smeju da koriste vaše lozinke
settings-passwords-apps-allowed-hint = Podešava se u odeljku Aplikacije

## Passwords and keys: apps with access

settings-passwords-stores = Prijave aplikacija
settings-passwords-stores-count = { $count ->
    [one] { $count } sačuvana prijava
    [few] { $count } sačuvane prijave
   *[other] { $count } sačuvanih prijava
}
settings-passwords-forget = Zaboravi
settings-passwords-forget-title = Zaboraviti šta je aplikacija { $app } sačuvala?
settings-passwords-forget-description = Aplikacija { $app } gubi prijave koje je ovde čuvala, pa ćete možda morati ponovo da se prijavite u nju.

## Passwords and keys: recent access

settings-passwords-history = Nedavni pristup
settings-passwords-history-read = Aplikacija { $app } je koristila „{ $item }“
settings-passwords-history-read-unnamed = Aplikacija { $app } je koristila sačuvanu lozinku
settings-passwords-history-saved = Aplikacija { $app } je sačuvala „{ $item }“
settings-passwords-history-saved-unnamed = Aplikacija { $app } je sačuvala lozinku
settings-passwords-history-deleted = Aplikacija { $app } je izbrisala „{ $item }“
settings-passwords-history-deleted-unnamed = Aplikacija { $app } je izbrisala sačuvanu lozinku
settings-passwords-history-denied = Aplikaciji { $app } nije dozvoljeno da koristi „{ $item }“
settings-passwords-history-denied-unnamed = Aplikaciji { $app } nije dozvoljeno da koristi sačuvanu lozinku
settings-passwords-history-signed = Aplikacija { $app } je potpisala pomoću „{ $item }“
settings-passwords-history-signed-unnamed = Aplikacija { $app } je potpisala pomoću sačuvane lozinke
settings-passwords-history-clear = Obriši istoriju
settings-passwords-history-clear-button = Obriši
settings-passwords-history-clear-title = Obrisati nedavni pristup?
settings-passwords-history-clear-confirm = Lista aplikacija koje su koristile privezak ključeva i kada se briše. Sačuvane lozinke i ključevi ostaju kakvi jesu.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH ključevi
settings-passwords-ssh-unnamed = Ključ bez naziva
settings-passwords-ssh-in-chip = Čuva se u bezbednosnom čipu
settings-passwords-ssh-added = Dodat { $when }
settings-passwords-ssh-confirm = Pitaj pre svake upotrebe
settings-passwords-ssh-confirm-label = Pitaj pre svake upotrebe ključa { $name }
settings-passwords-ssh-add-row = Dodaj ključ
settings-passwords-ssh-remove-title = Ukloniti „{ $name }“?
settings-passwords-ssh-remove-chip = Postoji samo u bezbednosnom čipu ovog računara, pa nestaje zauvek. Serveri koji prihvataju samo ovaj ključ više vas neće pustiti s njim.
settings-passwords-ssh-remove-description = Serveri koji prihvataju samo ovaj ključ više vas neće pustiti s njim. Ovo ne može da se opozove.
settings-passwords-ssh-add-title = Dodajte SSH ključ
settings-passwords-ssh-add-description = Novi ključ se pravi na ovom računaru. Kopirajte njegov javni ključ na servere na koje želite da se prijavljujete.
settings-passwords-ssh-name = Naziv
settings-passwords-ssh-name-placeholder = Na primer, poslovni laptop
settings-passwords-ssh-chip = Čuvaj u bezbednosnom čipu
settings-passwords-ssh-chip-description = Nikad ne može da se kopira sa ovog računara, čak ni od vas
settings-passwords-ssh-chip-unsupported = Bezbednosni čip ovog računara ne može da čuva SSH ključeve
settings-passwords-ssh-add = Dodaj ključ
