## Shared buttons

settings-protection-cancel = Anulo
settings-protection-close = Mbyll
settings-protection-restart = Rinis
settings-protection-remove = Hiq
settings-protection-turn-on = Aktivizo
settings-protection-set-up = Konfiguro

## Privacy: screen lock

settings-privacy-screen-lock = Bllokimi i ekranit
settings-privacy-screen-off = Ekrani fiket
settings-privacy-screen-off-never = Asnjëherë
settings-privacy-lock-when-off = Blloko ekranin kur fiket
settings-privacy-lock-after = Blloko pas
settings-privacy-lock-after-hint = Sa të pritet pasi fiket ekrani
settings-privacy-lock-immediately = Menjëherë

## Privacy: location, camera and microphone

settings-privacy-app-access = Qasja e aplikacioneve
settings-privacy-location-services = Shërbimet e vendndodhjes
settings-privacy-location-services-hint = U lejon aplikacioneve të gjejnë ku je, për hartat, motin dhe zonat kohore
settings-privacy-camera-allow = Lejo aplikacionet të përdorin kamerën
settings-privacy-microphone-allow = Lejo aplikacionet të përdorin mikrofonin

## Privacy: file history

settings-privacy-file-history = Historiku i skedarëve
settings-privacy-remember-files = Mbaj mend skedarët e përdorur së fundi
settings-privacy-keep-history = Mbaje historikun për
settings-privacy-keep-forever = Përgjithmonë
settings-privacy-clear-history = Pastro historikun
settings-privacy-clear = Pastro
settings-privacy-clear-title = Të pastrohet historiku i skedarëve?
settings-privacy-clear-description = Aplikacionet nuk do t’i shfaqin më skedarët që hape së fundi. Skedarët mbeten aty ku janë.

## Privacy: trash and temporary files

settings-privacy-cleanup = Koshi dhe skedarët e përkohshëm
settings-privacy-empty-trash = Zbraz koshin automatikisht
settings-privacy-delete-temp = Fshi automatikisht skedarët e përkohshëm
settings-privacy-delete-temp-hint = Skedarët e tu në dosjet e përkohshme që nuk i ka përdorur asgjë së fundi
settings-privacy-delete-after = Fshi pas

## Security: summary at the top of the page

settings-security-protections = Mbrojtjet
settings-security-protected = Pajisja jote është e mbrojtur
settings-security-could-be-safer = Pajisja jote mund të ishte më e sigurt
settings-security-not-encrypted-description = Disku i saj nuk është i enkriptuar, ndaj kushdo që e nxjerr mund të lexojë skedarët e tu.
settings-security-firmware-ready-description = Përditësimet e firmware për harduerin tënd janë gati te Përditësimet.
settings-security-encrypted-secure-boot = Disku yt është i enkriptuar dhe Secure Boot kontrollon si niset.
settings-security-encrypted = Disku yt është i enkriptuar.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Vetëm softuer i besuar mund ta nisë këtë kompjuter
settings-security-chip = Çipi i sigurisë
settings-security-chip-description = Mban çelësat të sigurt dhe kontrollon si u nis ky kompjuter
settings-firmware-updates-ready = Përditësimet e firmware janë gati
settings-firmware-updates-count = { $count ->
    [one] { $count } përditësim për harduerin tënd te Përditësimet
   *[other] { $count } përditësime për harduerin tënd te Përditësimet
}

## Security: signed startup

settings-security-signed-startup = Nisja e nënshkruar
settings-security-signed-startup-on = Menyja e nisjes dhe sistemi janë të nënshkruara për këtë kompjuter
settings-security-signed-startup-purpose = Lejon të nisë këtë kompjuter vetëm softuerin e nënshkruar për të
settings-security-signed-startup-restart = Fillon të përdoret pasi të rinisësh
settings-security-try-again = Provo sërish

## Security: games with anti-cheat

settings-security-anti-cheat = Lojërat me anti-cheat
settings-security-anti-cheat-ready = Gati për lojërat me anti-cheat
settings-security-anti-cheat-removing = Hiq çelësat e tjerë në ekranin blu kur të rinisësh
settings-security-anti-cheat-luft-key = Epic duhet ende ta shtojë çelësin e Luft në listën e vet
settings-security-anti-cheat-ready-description = Lojërat mund të kontrollojnë si u nis ky kompjuter

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Hiq çelësat kur të rinisësh
settings-security-key-steps-remove-description = Pasi të rinisësh, një ekran blu pyet për heqjen e çelësave. Pret vetëm 10 sekonda, ndaj shtyp një tast sapo të shfaqet.
settings-security-key-enter = Enter
settings-security-key-code = Kodi { $code }
settings-security-key-steps-remove-missed = Nëse e humbet, kompjuteri niset si zakonisht dhe mund të provosh sërish këtu.
settings-security-later = Më vonë
settings-security-restart-now = Rinis tani

## Security: hardware security level

settings-security-hardware = Siguria e harduerit
settings-security-hardware-level-0 = Hardueri yt ka pak nga mbrojtjet që mund të kishte
settings-security-hardware-level-1 = Hardueri yt ka mbrojtjet bazë
settings-security-hardware-level-2 = Hardueri yt ka mbrojtjet e rëndësishme
settings-security-hardware-level-3 = Hardueri yt është i mbrojtur mirë
settings-security-hardware-level-4 = Hardueri yt mbrohet vetë ndërsa punon
settings-security-hardware-level-5 = Hardueri yt mbrohet vetë dhe mund ta provojë
settings-security-hardware-description = { $summary }, niveli { $level } nga { $highest }.
settings-security-hardware-next = Për nivelin tjetër
settings-security-hardware-highest = Ky është niveli më i lartë që ekziston.
settings-security-hardware-inactive = Joaktive tani
settings-security-hardware-fix-maker = { $count ->
    [one] Këtë mund ta shtojë vetëm prodhuesi i kompjuterit tënd, zakonisht me një përditësim firmware:
   *[other] Këto mund t’i shtojë vetëm prodhuesi i kompjuterit tënd, zakonisht me një përditësim firmware:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Kjo mund të aktivizohet te cilësimet e firmware të kompjuterit tënd:
   *[other] Këto mund të aktivizohen te cilësimet e firmware të kompjuterit tënd:
}
settings-security-hardware-fix-system = { $count ->
    [one] Kjo varet nga mënyra si është konfiguruar sistemi:
   *[other] Këto varen nga mënyra si është konfiguruar sistemi:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Kjo nuk ofrohet në këtë kompjuter:
   *[other] Këto nuk ofrohen në këtë kompjuter:
}

## Device encryption

settings-encryption = Enkriptimi i pajisjes
settings-encryption-not-encrypted = Joaktiv
settings-encryption-starts-differently = Ky kompjuter tani niset ndryshe

## Device encryption: other drives

settings-encryption-drives = Disqet e tjerë
settings-encryption-drives-hint = Enkripto disqe të tjerë dhe memorie USB te Disqet
settings-encryption-drive-encrypting = Po enkriptohet një disk, { $percent } kryer
settings-encryption-drive-encrypting-paused = Po enkriptohet një disk, ndalur në { $percent }
settings-encryption-drive-decrypting = Po dekriptohet një disk, { $percent } kryer
settings-encryption-drive-decrypting-paused = Po dekriptohet një disk, ndalur në { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } disk i enkriptuar zhbllokohet me këtë kompjuter
   *[other] { $count } disqe të enkriptuar zhbllokohen me këtë kompjuter
}

## Passwords and keys (the keyring)

settings-passwords-title = Fjalëkalimet dhe çelësat
settings-passwords-not-running = Vargu yt i çelësave nuk është në punë
settings-passwords-locked = I bllokuar
settings-passwords-contents = { $count ->
    [0] Ende asgjë e ruajtur
    [one] { $count } fjalëkalim ose çelës
   *[other] { $count } fjalëkalime dhe çelësa
}
settings-passwords-protected-chip = I mbrojtur nga fjalëkalimi yt dhe çipi i sigurisë
settings-passwords-protected = I mbrojtur nga fjalëkalimi yt
settings-passwords-unlock = Zhblloko
settings-passwords-lock = Blloko
settings-passwords-seal-title = Vulos me çipin e sigurisë
settings-passwords-seal-description = Kopjet e tyre nuk mund të hapen në një kompjuter tjetër
settings-passwords-seal = Vulos
settings-passwords-fingerprint-on = Zhbllokohet me gjurmën e gishtit
settings-passwords-fingerprint-on-description = Kur hyn me të, zhbllokohen edhe fjalëkalimet e tua
settings-passwords-fingerprint = Zhblloko me gjurmën e gishtit
settings-passwords-fingerprint-description = Shto fillimisht një gjurmë gishti te Përdoruesit
settings-passwords-pin = Kërko një PIN pas gjurmës së gishtit
settings-passwords-pin-locked = Zhblloko vargun e çelësave për ta ndryshuar këtë
settings-passwords-pin-description = Që vetëm gjurma e gishtit të mos mjaftojë për t’i zhbllokuar
settings-passwords-lock-with-screen = Blloko bashkë me ekranin
settings-passwords-apps = Hyrjet dhe veprimtaria e aplikacioneve
settings-passwords-apps-locked = Zhblloko vargun e çelësave për t’i parë
settings-passwords-apps-description = Çfarë ruajnë aplikacionet këtu dhe kur e përdorën
settings-passwords-apps-allowed = Cilat aplikacione mund të përdorin fjalëkalimet e tua
settings-passwords-apps-allowed-hint = Caktohet te Aplikacionet

## Passwords and keys: apps with access

settings-passwords-stores = Hyrjet e aplikacioneve
settings-passwords-stores-count = { $count ->
    [one] { $count } hyrje e ruajtur
   *[other] { $count } hyrje të ruajtura
}
settings-passwords-forget = Harro
settings-passwords-forget-title = Të harrohet ajo që ruajti { $app }?
settings-passwords-forget-description = { $app } humbet hyrjet që mbante këtu, ndaj mund të duhet të hysh sërish në të.

## Passwords and keys: recent access

settings-passwords-history = Qasjet e fundit
settings-passwords-history-read = { $app } përdori “{ $item }”
settings-passwords-history-read-unnamed = { $app } përdori një fjalëkalim të ruajtur
settings-passwords-history-saved = { $app } ruajti “{ $item }”
settings-passwords-history-saved-unnamed = { $app } ruajti një fjalëkalim
settings-passwords-history-deleted = { $app } fshiu “{ $item }”
settings-passwords-history-deleted-unnamed = { $app } fshiu një fjalëkalim të ruajtur
settings-passwords-history-denied = { $app } nuk u lejua të përdorë “{ $item }”
settings-passwords-history-denied-unnamed = { $app } nuk u lejua të përdorë një fjalëkalim të ruajtur
settings-passwords-history-signed = { $app } nënshkroi me “{ $item }”
settings-passwords-history-signed-unnamed = { $app } nënshkroi me një fjalëkalim të ruajtur
settings-passwords-history-clear = Pastro historikun
settings-passwords-history-clear-button = Pastro
settings-passwords-history-clear-title = Të pastrohen qasjet e fundit?
settings-passwords-history-clear-confirm = Lista se cilat aplikacione e përdorën vargun e çelësave dhe kur fshihet. Fjalëkalimet dhe çelësat e ruajtur mbeten siç janë.

## Passwords and keys: SSH keys

settings-passwords-ssh = Çelësat SSH
settings-passwords-ssh-unnamed = Çelës pa emër
settings-passwords-ssh-in-chip = Ruhet në çipin e sigurisë
settings-passwords-ssh-added = Shtuar { $when }
settings-passwords-ssh-confirm = Pyet para çdo përdorimi
settings-passwords-ssh-confirm-label = Pyet para çdo përdorimi të { $name }
settings-passwords-ssh-add-row = Shto një çelës
settings-passwords-ssh-remove-title = Të hiqet “{ $name }”?
settings-passwords-ssh-remove-chip = Ekziston vetëm në çipin e sigurisë së këtij kompjuteri, ndaj zhduket përgjithmonë. Serverët që pranojnë vetëm këtë çelës nuk do të të lejojnë më të hysh me të.
settings-passwords-ssh-remove-description = Serverët që pranojnë vetëm këtë çelës nuk do të të lejojnë më të hysh me të. Ky veprim nuk mund të zhbëhet.
settings-passwords-ssh-add-title = Shto një çelës SSH
settings-passwords-ssh-add-description = Krijohet një çelës i ri në këtë kompjuter. Kopjoje çelësin e tij publik te serverët ku do të hysh.
settings-passwords-ssh-name = Emri
settings-passwords-ssh-name-placeholder = Për shembull, laptopi i punës
settings-passwords-ssh-chip = Ruaje në çipin e sigurisë
settings-passwords-ssh-chip-description = Nuk mund të kopjohet kurrë jashtë këtij kompjuteri, as nga ti
settings-passwords-ssh-chip-unsupported = Çipi i sigurisë i këtij kompjuteri nuk mund të mbajë çelësa SSH
settings-passwords-ssh-add = Shto çelësin
