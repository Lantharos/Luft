## Window title bar buttons (screen-reader labels)

ui-window-minimize = Umanji
ui-window-maximize = Uvećaj
ui-window-close = Zatvori

## Text editing context menu

ui-edit-cut = Iseci
ui-edit-copy = Kopiraj
ui-edit-paste = Nalepi
ui-edit-select-all = Izaberi sve

## Form controls

ui-select-placeholder = Izaberite
ui-password-show = Prikaži lozinku
ui-password-hide = Sakrij lozinku
ui-toast-dismiss = Odbaci

## Media playback controls

ui-media-play = Pusti
ui-media-pause = Pauziraj
ui-media-mute = Isključi zvuk
ui-media-unmute = Uključi zvuk
ui-media-volume = Jačina zvuka
ui-media-position = Pozicija

## Pictures in documents

ui-remote-images-hidden = Slike sa veba su sakrivene
ui-remote-images-show = Prikaži

## Splitting a drive between Windows and Luft

ui-split-space = Prostor za Luft
ui-split-windows-size = { $size }, zauzeto { $used }

## Recovery key

ui-recovery-key-label = Ključ za oporavak { $key }
ui-recovery-key-save = Sačuvaj u datoteku
ui-recovery-key-print = Odštampaj
ui-recovery-key-copy = Kopiraj
ui-recovery-key-saved = Sačuvano
ui-recovery-key-printing = Poslato štampaču
ui-recovery-key-copied = Kopirano

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Desni kažiprst
    .inline = desni kažiprst
ui-finger-left-index = Levi kažiprst
    .inline = levi kažiprst
ui-finger-right-thumb = Desni palac
    .inline = desni palac
ui-finger-left-thumb = Levi palac
    .inline = levi palac
ui-finger-right-middle = Desni srednji prst
    .inline = desni srednji prst
ui-finger-left-middle = Levi srednji prst
    .inline = levi srednji prst
ui-finger-right-ring = Desni domali prst
    .inline = desni domali prst
ui-finger-left-ring = Levi domali prst
    .inline = levi domali prst
ui-finger-right-little = Desni mali prst
    .inline = desni mali prst
ui-finger-left-little = Levi mali prst
    .inline = levi mali prst

ui-fingerprint-place = Stavite { $finger } na senzor.
ui-fingerprint-swipe = Prevucite { $finger } preko senzora.
ui-fingerprint-stage-passed = Dobro. Podignite prst, pa ga ponovo stavite.
ui-fingerprint-stage-passed-swipe = Dobro. Prevucite ponovo.
ui-fingerprint-retry = Očitavanje nije uspelo. Pokušajte ponovo.
ui-fingerprint-swipe-too-short = Prevucite malo sporije.
ui-fingerprint-not-centered = Postavite prst na sredinu senzora.
ui-fingerprint-remove-and-retry = Podignite prst i pokušajte ponovo.
ui-fingerprint-added = Otisak prsta je dodat.
ui-fingerprint-full = Čitač nema mesta za još jedan otisak prsta.
ui-fingerprint-disconnected = Čitač otiska prsta je prestao da odgovara. Pokušajte ponovo za trenutak.
ui-fingerprint-duplicate = Čitač već ima sačuvan ovaj prst, verovatno preko sistema Windows ili drugog naloga. Koristite drugi prst.
ui-fingerprint-failed = Dodavanje ovog otiska prsta nije uspelo. Pokušajte ponovo.

## Sizes and times

ui-time-just-now = upravo sada
ui-time-yesterday = Juče, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Otkaži
ui-dialog-close = Zatvori
ui-dialog-back = Nazad
ui-dialog-continue = Nastavi
ui-dialog-done = Gotovo

## Passphrases

ui-passphrase-field = Pristupna fraza
ui-passphrase-confirm = Potvrda
ui-passphrase-type-again = Unesite ponovo
ui-passphrase-length = { $min ->
    [one] Najmanje { $min } znak
    [few] Najmanje { $min } znaka
   *[other] Najmanje { $min } znakova
}
ui-passphrase-mismatch = Pristupne fraze se ne poklapaju

## Encryption

ui-encryption-checking = Provera

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Koristite najmanje { $count } znak
    [few] Koristite najmanje { $count } znaka
   *[other] Koristite najmanje { $count } znakova
}
ui-password-strength-weak = Slaba. Duže lozinke sastavljene od više reči teže je pogoditi.
ui-password-strength-fair = Osrednja. Sa još nekoliko znakova biće jača.
ui-password-strength-strong = Jaka

## Color picker

ui-color-lightness = Svetlina
