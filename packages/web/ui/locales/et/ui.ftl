## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimeeri
ui-window-maximize = Maksimeeri
ui-window-close = Sulge

## Text editing context menu

ui-edit-cut = Lõika
ui-edit-copy = Kopeeri
ui-edit-paste = Kleebi
ui-edit-select-all = Vali kõik

## Form controls

ui-select-placeholder = Vali
ui-password-show = Kuva salasõna
ui-password-hide = Peida salasõna
ui-toast-dismiss = Sulge
ui-toast-details = Üksikasjad

## Media playback controls

ui-media-play = Esita
ui-media-pause = Peata
ui-media-mute = Vaigista
ui-media-unmute = Tühista vaigistus
ui-media-volume = Helitugevus
ui-media-position = Esituskoht

## Pictures in documents

ui-remote-images-hidden = Veebist pärit pildid on peidetud
ui-remote-images-show = Kuva

## Splitting a drive between Windows and Luft

ui-split-space = Ruum Lufti jaoks
ui-split-windows-size = { $size }, kasutusel { $used }

## Recovery key

ui-recovery-key-label = Taastevõti { $key }
ui-recovery-key-save = Salvesta faili
ui-recovery-key-print = Prindi
ui-recovery-key-copy = Kopeeri
ui-recovery-key-saved = Salvestatud
ui-recovery-key-printing = Saadetud printerisse
ui-recovery-key-copied = Kopeeritud

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Parem nimetissõrm
    .inline = parem nimetissõrm
ui-finger-left-index = Vasak nimetissõrm
    .inline = vasak nimetissõrm
ui-finger-right-thumb = Parem pöial
    .inline = parem pöial
ui-finger-left-thumb = Vasak pöial
    .inline = vasak pöial
ui-finger-right-middle = Parem keskmine sõrm
    .inline = parem keskmine sõrm
ui-finger-left-middle = Vasak keskmine sõrm
    .inline = vasak keskmine sõrm
ui-finger-right-ring = Parem sõrmusesõrm
    .inline = parem sõrmusesõrm
ui-finger-left-ring = Vasak sõrmusesõrm
    .inline = vasak sõrmusesõrm
ui-finger-right-little = Parem väike sõrm
    .inline = parem väike sõrm
ui-finger-left-little = Vasak väike sõrm
    .inline = vasak väike sõrm
ui-fingerprint-place = Aseta oma { $finger } andurile.
ui-fingerprint-swipe = Libista oma { $finger } üle anduri.
ui-fingerprint-stage-passed = Hästi. Tõsta sõrm üles ja aseta see uuesti.
ui-fingerprint-stage-passed-swipe = Hästi. Libista uuesti.
ui-fingerprint-retry = Sõrmejälge ei õnnestunud lugeda. Proovi uuesti.
ui-fingerprint-swipe-too-short = Libista veidi aeglasemalt.
ui-fingerprint-not-centered = Aseta sõrm anduri keskele.
ui-fingerprint-remove-and-retry = Tõsta sõrm üles ja proovi uuesti.
ui-fingerprint-added = Sõrmejälg on lisatud.
ui-fingerprint-full = Lugejasse ei mahu enam ühtegi sõrmejälge.
ui-fingerprint-disconnected = Sõrmejäljelugeja lakkas vastamast. Proovi hetke pärast uuesti.
ui-fingerprint-duplicate = See sõrm on lugejasse juba salvestatud, tõenäoliselt Windowsis või mõnes teises kontos. Kasuta teist sõrme.
ui-fingerprint-failed = Seda sõrmejälge ei õnnestunud lisada. Proovi uuesti.

## Sizes and times

ui-time-just-now = äsja
ui-time-yesterday = Eile, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Loobu
ui-dialog-close = Sulge
ui-dialog-back = Tagasi
ui-dialog-continue = Jätka
ui-dialog-done = Valmis

## Passphrases

ui-passphrase-field = Paroolifraas
ui-passphrase-confirm = Kinnita
ui-passphrase-type-again = Tipi uuesti
ui-passphrase-length =
    { $min ->
        [one] Vähemalt { $min } märk
       *[other] Vähemalt { $min } märki
    }
ui-passphrase-mismatch = Paroolifraasid ei ühti

## Encryption

ui-encryption-checking = Kontrollimine
ui-recovery-key-checked = Ülesmärgitud
ui-recovery-key-save-failed = Võtme salvestamine ei õnnestunud
ui-recovery-key-print-failed = Võtme printimine ei õnnestunud
ui-recovery-key-copy-failed = Võtme kopeerimine ei õnnestunud
ui-recovery-key-write = Märgi üles
ui-recovery-key-write-title = Talleta oma taasetvõti
ui-recovery-key-written = Ma olen nad üles tähendanud
ui-recovery-key-write-description = Kirjuta need 12 sõna paberile või välisesse salasõnalaekasse just selles järjekorras. Hoia paberit või salasõnalaegast turvalisel viisil sellest arvutist eemal.
ui-recovery-key-check-title = Kontrolli, mida oled üles tähendanud
ui-recovery-key-word = { $number }. sõna
ui-recovery-key-word-wrong = See pole { $number }. sõna
ui-recovery-key-check = Sisesta { $first }., { $second }. ja { $third }. sõna oma paberilt või salasõnalaekast. Igaühe puhul piisab neljast tähest.

## Password strength

ui-password-strength-minimum =
    { $count ->
        [one] Kasuta vähemalt { $count } märki
       *[other] Kasuta vähemalt { $count } märki
    }
ui-password-strength-weak = Nõrk. Pikemaid ja mitmest sõnast koosnevaid salasõnu on raskem ära arvata.
ui-password-strength-fair = Rahuldav. Mõne märgi lisamine muudab selle tugevamaks.
ui-password-strength-strong = Tugev

## Color picker

ui-color-lightness = Heledus
