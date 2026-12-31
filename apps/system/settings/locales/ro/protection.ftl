## Shared buttons

settings-protection-cancel = Anulează
settings-protection-close = Închide
settings-protection-restart = Repornește
settings-protection-remove = Elimină
settings-protection-turn-on = Activează
settings-protection-set-up = Configurează

## Privacy: screen lock

settings-privacy-screen-lock = Blocarea ecranului
settings-privacy-screen-off = Oprirea ecranului
settings-privacy-screen-off-never = Niciodată
settings-privacy-lock-when-off = Blochează ecranul când se oprește
settings-privacy-lock-after = Blochează după
settings-privacy-lock-after-hint = Cât timp se așteaptă după oprirea ecranului
settings-privacy-lock-immediately = Imediat

## Privacy: location, camera and microphone

settings-privacy-app-access = Accesul aplicațiilor
settings-privacy-location-services = Servicii de localizare
settings-privacy-location-services-hint = Permite aplicațiilor să afle unde vă aflați, pentru hărți, vreme și fusuri orare
settings-privacy-camera-allow = Permite aplicațiilor să folosească camera
settings-privacy-microphone-allow = Permite aplicațiilor să folosească microfonul

## Privacy: file history

settings-privacy-file-history = Istoric fișiere
settings-privacy-remember-files = Reține fișierele folosite recent
settings-privacy-keep-history = Păstrează istoricul
settings-privacy-keep-forever = Pentru totdeauna
settings-privacy-clear-history = Șterge istoricul
settings-privacy-clear = Șterge
settings-privacy-clear-title = Ștergeți istoricul fișierelor?
settings-privacy-clear-description = Aplicațiile nu vor mai afișa fișierele deschise recent. Fișierele rămân unde sunt.

## Privacy: trash and temporary files

settings-privacy-cleanup = Coș de gunoi și fișiere temporare
settings-privacy-empty-trash = Golește automat coșul de gunoi
settings-privacy-delete-temp = Șterge automat fișierele temporare
settings-privacy-delete-temp-hint = Fișierele din folderele temporare pe care nu le-a mai folosit nimic în ultima vreme
settings-privacy-delete-after = Șterge după

## Security: summary at the top of the page

settings-security-protections = Protecții
settings-security-protected = Dispozitivul este protejat
settings-security-could-be-safer = Dispozitivul ar putea fi mai sigur
settings-security-not-encrypted-description = Discul său nu este criptat, așa că oricine îl scoate poate citi fișierele.
settings-security-firmware-ready-description = Actualizările de firmware pentru hardware sunt gata în Actualizări.
settings-security-encrypted-secure-boot = Discul este criptat, iar Secure Boot verifică modul în care pornește computerul.
settings-security-encrypted = Discul este criptat.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Doar software-ul de încredere poate porni acest computer
settings-security-chip = Cip de securitate
settings-security-chip-description = Păstrează cheile în siguranță și verifică modul în care a pornit computerul
settings-firmware-updates-ready = Actualizările de firmware sunt gata
settings-firmware-updates-count = { $count ->
    [one] { $count } actualizare pentru hardware în Actualizări
    [few] { $count } actualizări pentru hardware în Actualizări
   *[other] { $count } de actualizări pentru hardware în Actualizări
}

## Security: signed startup

settings-security-signed-startup = Pornire semnată
settings-security-signed-startup-on = Meniul de pornire și sistemul sunt semnate pentru acest computer
settings-security-signed-startup-purpose = Permite pornirea doar cu software semnat pentru acest computer
settings-security-signed-startup-restart = Se aplică după repornire
settings-security-try-again = Încearcă din nou

## Security: games with anti-cheat

settings-security-anti-cheat = Jocuri cu anti-cheat
settings-security-anti-cheat-ready = Pregătit pentru jocurile cu anti-cheat
settings-security-anti-cheat-removing = Eliminați celelalte chei pe ecranul albastru la repornire
settings-security-anti-cheat-luft-key = Epic trebuie încă să adauge în lista sa cheia sistemului Luft
settings-security-anti-cheat-ready-description = Jocurile pot verifica modul în care a pornit computerul

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Eliminați cheile la repornire
settings-security-key-steps-remove-description = După repornire, un ecran albastru vă întreabă dacă vreți să eliminați cheile. Așteaptă doar 10 secunde, așa că apăsați orice tastă imediat ce apare.
settings-security-key-enter = Enter
settings-security-key-code = Cod { $code }
settings-security-key-steps-remove-missed = Dacă îl ratați, computerul pornește normal și puteți încerca din nou de aici.
settings-security-later = Mai târziu
settings-security-restart-now = Repornește acum

## Security: hardware security level

settings-security-hardware = Securitate hardware
settings-security-hardware-level-0 = Hardware-ul are puține dintre protecțiile pe care le-ar putea avea
settings-security-hardware-level-1 = Hardware-ul are protecțiile de bază
settings-security-hardware-level-2 = Hardware-ul are protecțiile importante
settings-security-hardware-level-3 = Hardware-ul este bine protejat
settings-security-hardware-level-4 = Hardware-ul se apără singur în timpul funcționării
settings-security-hardware-level-5 = Hardware-ul se apără singur și poate dovedi asta
settings-security-hardware-description = { $summary }, nivelul { $level } din { $highest }.
settings-security-hardware-next = Pentru nivelul următor
settings-security-hardware-highest = Acesta este cel mai înalt nivel posibil.
settings-security-hardware-inactive = Momentan inactive
settings-security-hardware-fix-maker = { $count ->
    [one] Doar producătorul computerului poate adăuga această protecție, de obicei printr-o actualizare de firmware:
    [few] Doar producătorul computerului poate adăuga aceste protecții, de obicei printr-o actualizare de firmware:
   *[other] Doar producătorul computerului poate adăuga aceste protecții, de obicei printr-o actualizare de firmware:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Aceasta poate fi activată din setările de firmware ale computerului:
    [few] Acestea pot fi activate din setările de firmware ale computerului:
   *[other] Acestea pot fi activate din setările de firmware ale computerului:
}
settings-security-hardware-fix-system = { $count ->
    [one] Aceasta depinde de modul în care este configurat sistemul:
    [few] Acestea depind de modul în care este configurat sistemul:
   *[other] Acestea depind de modul în care este configurat sistemul:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Aceasta nu este disponibilă pe acest computer:
    [few] Acestea nu sunt disponibile pe acest computer:
   *[other] Acestea nu sunt disponibile pe acest computer:
}

## Device encryption

settings-encryption = Criptarea dispozitivului
settings-encryption-not-encrypted = Dezactivată
settings-encryption-starts-differently = Acest computer pornește acum altfel

## Device encryption: other drives

settings-encryption-drives = Alte unități
settings-encryption-drives-hint = Criptați alte unități și stickuri USB în aplicația Discuri
settings-encryption-drive-encrypting = Se criptează o unitate, finalizat: { $percent }
settings-encryption-drive-encrypting-paused = Criptarea unei unități este întreruptă la { $percent }
settings-encryption-drive-decrypting = Se decriptează o unitate, finalizat: { $percent }
settings-encryption-drive-decrypting-paused = Decriptarea unei unități este întreruptă la { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } unitate criptată se deblochează odată cu acest computer
    [few] { $count } unități criptate se deblochează odată cu acest computer
   *[other] { $count } de unități criptate se deblochează odată cu acest computer
}

## Passwords and keys (the keyring)

settings-passwords-title = Parole și chei
settings-passwords-not-running = Portcheiul nu rulează
settings-passwords-locked = Blocat
settings-passwords-contents = { $count ->
    [0] Nimic salvat încă
    [one] { $count } parolă sau cheie
    [few] { $count } parole și chei
   *[other] { $count } de parole și chei
}
settings-passwords-protected-chip = Protejat de parolă și de cipul de securitate
settings-passwords-protected = Protejat de parolă
settings-passwords-unlock = Deblochează
settings-passwords-lock = Blochează
settings-passwords-seal-title = Sigilare cu cipul de securitate
settings-passwords-seal-description = Copiile lor nu pot fi deschise pe alt computer
settings-passwords-seal = Sigilează
settings-passwords-fingerprint-on = Se deblochează cu amprenta
settings-passwords-fingerprint-on-description = Conectarea cu amprenta deblochează și parolele
settings-passwords-fingerprint = Deblocare cu amprenta
settings-passwords-fingerprint-description = Adăugați mai întâi o amprentă în Utilizatori
settings-passwords-pin = Cere un PIN după amprentă
settings-passwords-pin-locked = Deblocați portcheiul pentru a schimba asta
settings-passwords-pin-description = Ca amprenta să nu le poată debloca singură
settings-passwords-lock-with-screen = Blocare odată cu ecranul
settings-passwords-apps = Conectări și activitate ale aplicațiilor
settings-passwords-apps-locked = Deblocați portcheiul pentru a le vedea
settings-passwords-apps-description = Ce păstrează aplicațiile aici și când le-au folosit
settings-passwords-apps-allowed = Ce aplicații pot folosi parolele dumneavoastră
settings-passwords-apps-allowed-hint = Se setează în Aplicații

## Passwords and keys: apps with access

settings-passwords-stores = Date de conectare ale aplicațiilor
settings-passwords-stores-count = { $count ->
    [one] { $count } conectare salvată
    [few] { $count } conectări salvate
   *[other] { $count } de conectări salvate
}
settings-passwords-forget = Elimină
settings-passwords-forget-title = Eliminați ce a salvat aplicația { $app }?
settings-passwords-forget-description = Aplicația { $app } pierde datele de conectare păstrate aici, așa că s-ar putea să trebuiască să vă conectați din nou în ea.

## Passwords and keys: recent access

settings-passwords-history = Acces recent
settings-passwords-history-read = Aplicația { $app } a folosit „{ $item }”
settings-passwords-history-read-unnamed = Aplicația { $app } a folosit o parolă salvată
settings-passwords-history-saved = Aplicația { $app } a salvat „{ $item }”
settings-passwords-history-saved-unnamed = Aplicația { $app } a salvat o parolă
settings-passwords-history-deleted = Aplicația { $app } a șters „{ $item }”
settings-passwords-history-deleted-unnamed = Aplicația { $app } a șters o parolă salvată
settings-passwords-history-denied = Aplicației { $app } nu i s-a permis să folosească „{ $item }”
settings-passwords-history-denied-unnamed = Aplicației { $app } nu i s-a permis să folosească o parolă salvată
settings-passwords-history-signed = Aplicația { $app } a semnat cu „{ $item }”
settings-passwords-history-signed-unnamed = Aplicația { $app } a semnat cu o parolă salvată
settings-passwords-history-clear = Șterge istoricul
settings-passwords-history-clear-button = Șterge
settings-passwords-history-clear-title = Ștergeți accesul recent?
settings-passwords-history-clear-confirm = Lista cu aplicațiile care au folosit portcheiul și momentele în care l-au folosit este ștearsă. Parolele și cheile salvate rămân neschimbate.

## Passwords and keys: SSH keys

settings-passwords-ssh = Chei SSH
settings-passwords-ssh-unnamed = Cheie fără nume
settings-passwords-ssh-in-chip = Păstrată în cipul de securitate
settings-passwords-ssh-added = Adăugată { $when }
settings-passwords-ssh-confirm = Întreabă înainte de fiecare utilizare
settings-passwords-ssh-confirm-label = Întreabă înainte de fiecare utilizare a cheii { $name }
settings-passwords-ssh-add-row = Adaugă o cheie
settings-passwords-ssh-remove-title = Eliminați „{ $name }”?
settings-passwords-ssh-remove-chip = Există doar în cipul de securitate al acestui computer, așa că dispare definitiv. Serverele care acceptă doar această cheie nu vă vor mai permite accesul cu ea.
settings-passwords-ssh-remove-description = Serverele care acceptă doar această cheie nu vă vor mai permite accesul cu ea. Acțiunea nu poate fi anulată.
settings-passwords-ssh-add-title = Adăugați o cheie SSH
settings-passwords-ssh-add-description = Pe acest computer se creează o cheie nouă. Copiați cheia ei publică pe serverele la care vreți să vă conectați.
settings-passwords-ssh-name = Nume
settings-passwords-ssh-name-placeholder = De exemplu, laptopul de la serviciu
settings-passwords-ssh-chip = Păstrează în cipul de securitate
settings-passwords-ssh-chip-description = Nimeni nu o poate copia vreodată de pe acest computer, nici măcar proprietarul
settings-passwords-ssh-chip-unsupported = Cipul de securitate al acestui computer nu poate păstra chei SSH
settings-passwords-ssh-add = Adaugă cheia
