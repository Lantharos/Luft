## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimiziraj
ui-window-maximize = Maksimiziraj
ui-window-close = Zatvori

## Text editing context menu

ui-edit-cut = Izreži
ui-edit-copy = Kopiraj
ui-edit-paste = Zalijepi
ui-edit-select-all = Odaberi sve

## Form controls

ui-select-placeholder = Odaberite
ui-password-show = Prikaži lozinku
ui-password-hide = Sakrij lozinku
ui-toast-dismiss = Odbaci

## Media playback controls

ui-media-play = Reprodukuj
ui-media-pause = Pauziraj
ui-media-mute = Isključi zvuk
ui-media-unmute = Uključi zvuk
ui-media-volume = Jačina zvuka
ui-media-position = Položaj

## Pictures in documents

ui-remote-images-hidden = Slike s weba su sakrivene
ui-remote-images-show = Prikaži

## Splitting a drive between Windows and Luft

ui-split-space = Prostor za Luft
ui-split-windows-size = { $size }, zauzeto { $used }

## Recovery key

ui-recovery-key-label = Ključ za oporavak { $key }
ui-recovery-key-save = Sačuvaj u fajl
ui-recovery-key-print = Štampaj
ui-recovery-key-copy = Kopiraj
ui-recovery-key-saved = Sačuvano
ui-recovery-key-printing = Poslano na štampač
ui-recovery-key-copied = Kopirano

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Desni kažiprst
    .inline = desni kažiprst
ui-finger-left-index = Lijevi kažiprst
    .inline = lijevi kažiprst
ui-finger-right-thumb = Desni palac
    .inline = desni palac
ui-finger-left-thumb = Lijevi palac
    .inline = lijevi palac
ui-finger-right-middle = Desni srednji prst
    .inline = desni srednji prst
ui-finger-left-middle = Lijevi srednji prst
    .inline = lijevi srednji prst
ui-finger-right-ring = Desni prstenjak
    .inline = desni prstenjak
ui-finger-left-ring = Lijevi prstenjak
    .inline = lijevi prstenjak
ui-finger-right-little = Desni mali prst
    .inline = desni mali prst
ui-finger-left-little = Lijevi mali prst
    .inline = lijevi mali prst

ui-fingerprint-place = Postavite { $finger } na senzor.
ui-fingerprint-swipe = Prevucite { $finger } preko senzora.
ui-fingerprint-stage-passed = Dobro. Podignite prst, pa ga ponovo postavite.
ui-fingerprint-stage-passed-swipe = Dobro. Prevucite ponovo.
ui-fingerprint-retry = Očitavanje nije uspjelo. Pokušajte ponovo.
ui-fingerprint-swipe-too-short = Prevucite malo sporije.
ui-fingerprint-not-centered = Postavite prst na sredinu senzora.
ui-fingerprint-remove-and-retry = Podignite prst i pokušajte ponovo.
ui-fingerprint-added = Otisak prsta je dodan.
ui-fingerprint-full = Na čitaču nema mjesta za još jedan otisak prsta.
ui-fingerprint-disconnected = Čitač otiska prsta je prestao odgovarati. Pokušajte ponovo za trenutak.
ui-fingerprint-duplicate = Čitač već ima sačuvan ovaj prst, vjerovatno iz Windowsa ili drugog računa. Koristite drugi prst.
ui-fingerprint-failed = Dodavanje ovog otiska prsta nije uspjelo. Pokušajte ponovo.

## Sizes and times

ui-time-just-now = upravo sada
ui-time-yesterday = Jučer, { $time }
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
ui-passphrase-type-again = Upišite ponovo
ui-passphrase-length = { $min ->
    [one] Najmanje { $min } znak
    [few] Najmanje { $min } znaka
   *[other] Najmanje { $min } znakova
}
ui-passphrase-mismatch = Pristupne fraze se ne podudaraju

## Encryption

ui-encryption-checking = Provjeravanje

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Koristite najmanje { $count } znak
    [few] Koristite najmanje { $count } znaka
   *[other] Koristite najmanje { $count } znakova
}
ui-password-strength-weak = Slaba. Duže lozinke s mješavinom riječi teže je pogoditi.
ui-password-strength-fair = Solidna. Još nekoliko znakova čini je jačom.
ui-password-strength-strong = Jaka

## Color picker

ui-color-lightness = Svjetlina
