## Shared buttons

settings-protection-cancel = Loobu
settings-protection-close = Sulge
settings-protection-restart = Taaskäivita
settings-protection-remove = Eemalda
settings-protection-turn-on = Lülita sisse
settings-protection-set-up = Seadista

## Privacy: screen lock

settings-privacy-screen-lock = Ekraanilukk
settings-privacy-screen-off = Ekraan lülitub välja
settings-privacy-screen-off-never = Mitte kunagi
settings-privacy-lock-when-off = Lukusta ekraan, kui see välja lülitub
settings-privacy-lock-after = Lukusta pärast
settings-privacy-lock-after-hint = Kui kaua oodata pärast ekraani väljalülitumist
settings-privacy-lock-immediately = Kohe

## Privacy: location, camera and microphone

settings-privacy-app-access = Rakenduste juurdepääs
settings-privacy-location-services = Asukohateenused
settings-privacy-location-services-hint = Rakendused saavad sinu asukoha teada kaartide, ilma ja ajavööndite jaoks
settings-privacy-camera-allow = Luba rakendustel kaamerat kasutada
settings-privacy-microphone-allow = Luba rakendustel mikrofoni kasutada

## Privacy: file history

settings-privacy-file-history = Failiajalugu
settings-privacy-remember-files = Jäta hiljuti kasutatud failid meelde
settings-privacy-keep-history = Säilita ajalugu
settings-privacy-keep-forever = Alatiseks
settings-privacy-clear-history = Tühjenda ajalugu
settings-privacy-clear = Tühjenda
settings-privacy-clear-title = Kas tühjendada failiajalugu?
settings-privacy-clear-description = Rakendused ei näita enam hiljuti avatud faile. Failid ise jäävad oma kohale.

## Privacy: trash and temporary files

settings-privacy-cleanup = Prügikast ja ajutised failid
settings-privacy-empty-trash = Tühjenda prügikast automaatselt
settings-privacy-delete-temp = Kustuta ajutised failid automaatselt
settings-privacy-delete-temp-hint = Sinu failid ajutistes kaustades, mida pole viimasel ajal kasutatud
settings-privacy-delete-after = Kustuta pärast

## Security: summary at the top of the page

settings-security-protections = Kaitsed
settings-security-protected = Sinu seade on kaitstud
settings-security-could-be-safer = Sinu seade võiks olla turvalisem
settings-security-not-encrypted-description = Selle ketas pole krüptitud, nii et igaüks, kes selle välja võtab, saab sinu faile lugeda.
settings-security-firmware-ready-description = Sinu riistvara püsivaravärskendused on lehel Värskendused valmis.
settings-security-encrypted-secure-boot = Sinu ketas on krüptitud ja Secure Boot kontrollib, kuidas see käivitub.
settings-security-encrypted = Sinu ketas on krüptitud.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Seda arvutit saab käivitada ainult usaldusväärne tarkvara
settings-security-chip = Turvakiip
settings-security-chip-description = Hoiab võtmeid turvaliselt ja kontrollib, kuidas arvuti käivitus
settings-firmware-updates-ready = Püsivaravärskendused on valmis
settings-firmware-updates-count =
    { $count ->
        [one] Lehel Värskendused on sinu riistvarale { $count } värskendus
       *[other] Lehel Värskendused on sinu riistvarale { $count } värskendust
    }

## Security: signed startup

settings-security-signed-startup = Allkirjastatud käivitus
settings-security-signed-startup-on = Alglaadimismenüü ja süsteem on selle arvuti jaoks allkirjastatud
settings-security-signed-startup-purpose = Lubab arvutit käivitada ainult selle arvuti jaoks allkirjastatud tarkvaral
settings-security-signed-startup-restart = Võetakse kasutusele pärast taaskäivitust
settings-security-try-again = Proovi uuesti

## Security: games with anti-cheat

settings-security-anti-cheat = Petmisvastase kaitsega mängud
settings-security-anti-cheat-ready = Valmis petmisvastase kaitsega mängudeks
settings-security-anti-cheat-removing = Taaskäivitamisel eemalda sinisel ekraanil teised võtmed
settings-security-anti-cheat-luft-key = Epic peab Lufti võtme veel oma loendisse lisama
settings-security-anti-cheat-ready-description = Mängud saavad kontrollida, kuidas see arvuti käivitus

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Eemalda võtmed taaskäivitamisel
settings-security-key-steps-remove-description = Pärast taaskäivitust küsib sinine ekraan võtmete eemaldamise kohta.
settings-security-key-enter = Enter
settings-security-key-code = Kood { $code }
settings-security-key-steps-remove-missed = Kui see vahele jääb, käivitub arvuti tavapäraselt ja saad siin uuesti proovida.
settings-security-later = Hiljem
settings-security-restart-now = Taaskäivita kohe

## Security: hardware security level

settings-security-hardware = Riistvara turve
settings-security-hardware-level-0 = Sinu riistvaral on vähe võimalikest kaitsetest
settings-security-hardware-level-1 = Sinu riistvaral on põhikaitsed
settings-security-hardware-level-2 = Sinu riistvaral on olulised kaitsed
settings-security-hardware-level-3 = Sinu riistvara on hästi kaitstud
settings-security-hardware-level-4 = Sinu riistvara kaitseb end töö ajal
settings-security-hardware-level-5 = Sinu riistvara kaitseb end ja suudab seda tõendada
settings-security-hardware-description = { $summary }, tase { $level }/{ $highest }.
settings-security-hardware-next = Järgmise taseme jaoks
settings-security-hardware-highest = See on kõrgeim olemasolev tase.
settings-security-hardware-inactive = Praegu pole aktiivne
settings-security-hardware-fix-maker =
    { $count ->
        [one] Seda saab lisada ainult sinu arvuti tootja, tavaliselt püsivaravärskendusega:
       *[other] Neid saab lisada ainult sinu arvuti tootja, tavaliselt püsivaravärskendusega:
    }
settings-security-hardware-fix-firmware =
    { $count ->
        [one] Selle saab sisse lülitada arvuti püsivara sätetes:
       *[other] Need saab sisse lülitada arvuti püsivara sätetes:
    }
settings-security-hardware-fix-system =
    { $count ->
        [one] See sõltub süsteemi seadistusest:
       *[other] Need sõltuvad süsteemi seadistusest:
    }
settings-security-hardware-fix-unknown =
    { $count ->
        [one] See pole selles arvutis saadaval:
       *[other] Need pole selles arvutis saadaval:
    }

## Device encryption

settings-encryption = Seadme krüptimine
settings-encryption-not-encrypted = Väljas
settings-encryption-starts-differently = See arvuti käivitub nüüd teisiti

## Device encryption: other drives

settings-encryption-drives = Muud kettad
settings-encryption-drives-hint = Krüpti muid kettaid ja USB-mälupulki rakenduses Kettad
settings-encryption-drive-encrypting = Ketta krüptimine, valmis { $percent }
settings-encryption-drive-encrypting-paused = Ketta krüptimine, peatatud: { $percent }
settings-encryption-drive-decrypting = Ketta dekrüptimine, valmis { $percent }
settings-encryption-drive-decrypting-paused = Ketta dekrüptimine, peatatud: { $percent }
settings-encryption-drives-auto-unlock =
    { $count ->
        [one] { $count } krüptitud ketas avaneb koos selle arvutiga
       *[other] { $count } krüptitud ketast avaneb koos selle arvutiga
    }

## Passwords and keys (the keyring)

settings-passwords-title = Salasõnad ja võtmed
settings-passwords-not-running = Võtmerõngas ei tööta
settings-passwords-locked = Lukus
settings-passwords-contents =
    { $count ->
        [0] Midagi pole veel salvestatud
        [one] { $count } salasõna või võti
       *[other] { $count } salasõna ja võtit
    }
settings-passwords-protected-chip = Kaitstud sinu salasõna ja turvakiibiga
settings-passwords-protected = Kaitstud sinu salasõnaga
settings-passwords-unlock = Ava lukustus
settings-passwords-lock = Lukusta
settings-passwords-seal-title = Pitseeri turvakiibiga
settings-passwords-seal-description = Nende koopiaid ei saa teises arvutis avada
settings-passwords-seal = Pitseeri
settings-passwords-fingerprint-on = Avaneb sinu sõrmejäljega
settings-passwords-fingerprint-on-description = Sellega sisselogimine avab ka sinu salasõnad
settings-passwords-fingerprint = Ava sõrmejäljega
settings-passwords-fingerprint-description = Lisa kõigepealt sõrmejälg lehel Kasutajad
settings-passwords-pin = Küsi pärast sõrmejälge PIN-koodi
settings-passwords-pin-locked = Selle muutmiseks ava võtmerõngas
settings-passwords-pin-description = Et ainult sõrmejäljega neid avada ei saaks
settings-passwords-lock-with-screen = Lukusta koos ekraaniga
settings-passwords-apps = Rakenduste sisselogimisandmed ja tegevus
settings-passwords-apps-locked = Nende nägemiseks ava võtmerõngas
settings-passwords-apps-description = Mida rakendused siin hoiavad ja millal nad seda kasutasid
settings-passwords-apps-allowed = Millised rakendused saavad sinu salasõnu kasutada
settings-passwords-apps-allowed-hint = Määratakse lehel Rakendused

## Passwords and keys: apps with access

settings-passwords-stores = Rakenduste sisselogimisandmed
settings-passwords-stores-count =
    { $count ->
        [one] { $count } salvestatud sisselogimine
       *[other] { $count } salvestatud sisselogimist
    }
settings-passwords-forget = Unusta
settings-passwords-forget-title = Kas unustame rakenduse { $app } salvestatud andmed?
settings-passwords-forget-description = Rakendus { $app } kaotab siin hoitud sisselogimisandmed, nii et pead võib-olla sellesse uuesti sisse logima.

## Passwords and keys: recent access

settings-passwords-history = Hiljutine juurdepääs
settings-passwords-history-read = { $app } kasutas kirjet „{ $item }“
settings-passwords-history-read-unnamed = { $app } kasutas salvestatud salasõna
settings-passwords-history-saved = { $app } salvestas kirje „{ $item }“
settings-passwords-history-saved-unnamed = { $app } salvestas salasõna
settings-passwords-history-deleted = { $app } kustutas kirje „{ $item }“
settings-passwords-history-deleted-unnamed = { $app } kustutas salvestatud salasõna
settings-passwords-history-denied = { $app } ei saanud luba kasutada kirjet „{ $item }“
settings-passwords-history-denied-unnamed = { $app } ei saanud luba kasutada salvestatud salasõna
settings-passwords-history-signed = { $app } allkirjastas võtmega „{ $item }“
settings-passwords-history-signed-unnamed = { $app } allkirjastas salvestatud salasõnaga
settings-passwords-history-clear = Tühjenda ajalugu
settings-passwords-history-clear-button = Tühjenda
settings-passwords-history-clear-title = Kas kustutame hiljutise juurdepääsu andmed?
settings-passwords-history-clear-confirm = Loend sellest, millised rakendused ja millal võtmerõngast kasutasid, kustutatakse. Salvestatud salasõnad ja võtmed jäävad alles.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-võtmed
settings-passwords-ssh-unnamed = Nimeta võti
settings-passwords-ssh-in-chip = Hoitakse turvakiibis
settings-passwords-ssh-added = Lisatud { $when }
settings-passwords-ssh-confirm = Küsi enne iga kasutust
settings-passwords-ssh-confirm-label = Küsi enne { $name } iga võtme kasutust
settings-passwords-ssh-add-row = Lisa võti
settings-passwords-ssh-remove-title = Kas eemaldame „{ $name }“?
settings-passwords-ssh-remove-chip = See on olemas ainult selle arvuti turvakiibis, seega kaob see jäädavalt. Serverid, mis aktsepteerivad ainult seda võtit, ei lase sind sellega enam sisse.
settings-passwords-ssh-remove-description = Serverid, mis aktsepteerivad ainult seda võtit, ei lase sind sellega enam sisse. Seda tegevust ei saa tagasi pöörata.
settings-passwords-ssh-add-title = SSH-võtme lisamine
settings-passwords-ssh-add-description = Selles arvutis luuakse uus võti. Kopeeri selle avalik võti serveritesse, kuhu soovid sisse logida.
settings-passwords-ssh-name = Nimi
settings-passwords-ssh-name-placeholder = Näiteks tööarvuti
settings-passwords-ssh-chip = Hoia turvakiibis
settings-passwords-ssh-chip-description = Seda ei saa kunagi sellest arvutist kopeerida, isegi mitte sina
settings-passwords-ssh-chip-unsupported = Selle arvuti turvakiip ei saa SSH-võtmeid hoida
settings-passwords-ssh-add = Lisa võti

settings-privacy-delete-screenshots = Kustuta ekraanitõmmised automaatselt
settings-privacy-delete-screenshots-hint = Vana ekraanitõmmised viskame esmalt prügikasti ja vajadusel saad neid taastada
settings-security-secure-boot-unfinished = Secure Boot pole Lufti jaoks veel seadistatud
settings-security-signed-startup-finish = Järgmisel taaskäivitusel lõpeta sinisest ekraanivaatest Secure Booti seadistamine
settings-security-signed-startup-retry = Sinine käivitusekraan jäi vahele. Näed seda järgmisel taaskäivitusel uuesti
settings-security-signed-startup-gave-up = Secure Boot jäi mitme taaskäivituse käigus seadistamata
settings-secure-boot-off = Secure Boot pole kasutusel
settings-secure-boot-not-set-up = Pole veel Lufti jaoks seadistatud
settings-secure-boot-off-description = Saad ta sisse lülitada oma arvuti püsivara seadistustest
settings-secure-boot-ready = Seadista Lufti jaoks
settings-secure-boot-pending-title = Lõpeta Secure Booti seadistamine
settings-secure-boot-pending-description = Käivita arvuti uuesti ja sinise käivitusekraani kuvamisel järgi seal nimetatud samme
settings-secure-boot-missed-description = Sinine ekraan jäi viimati märkamata. Taaskäivita ja proovi sama koodiga uuesti
settings-secure-boot-none-title = Seadista Luft Secure Boot'i jaoks
settings-secure-boot-none-description = Vaja on üks taaskäivitus ja sisestad algkäivitusel sinises ekraanivaates ühe koodi
settings-remote-login-key-add = Lisa võti
settings-remote-login-key-add-title = Võtme lisamine
settings-remote-login-key = Avalik võti
settings-remote-login-key-add-description = Kopeeri ühendatava seadme avalik võti või vali selle .pub-fail. Kui seadmel seda pole, saad selle luua käsuga ssh-keygen.
settings-remote-login-key-choose = Vali fail…
settings-remote-login-key-add-button = Lisa võti
