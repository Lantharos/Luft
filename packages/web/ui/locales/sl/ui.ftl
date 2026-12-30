## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimiraj
ui-window-maximize = Maksimiraj
ui-window-close = Zapri

## Text editing context menu

ui-edit-cut = Izreži
ui-edit-copy = Kopiraj
ui-edit-paste = Prilepi
ui-edit-select-all = Izberi vse

## Form controls

ui-select-placeholder = Izberite
ui-password-show = Pokaži geslo
ui-password-hide = Skrij geslo
ui-toast-dismiss = Opusti

## Media playback controls

ui-media-play = Predvajaj
ui-media-pause = Začasno ustavi
ui-media-mute = Izklopi zvok
ui-media-unmute = Vklopi zvok
ui-media-volume = Glasnost
ui-media-position = Položaj

## Pictures in documents

ui-remote-images-hidden = Slike s spleta so skrite
ui-remote-images-show = Pokaži

## Splitting a drive between Windows and Luft

ui-split-space = Prostor za Luft
ui-split-windows-size = { $size }, zasedeno { $used }

## Recovery key

ui-recovery-key-label = Obnovitveni ključ { $key }
ui-recovery-key-save = Shrani v datoteko
ui-recovery-key-print = Natisni
ui-recovery-key-copy = Kopiraj
ui-recovery-key-saved = Shranjeno
ui-recovery-key-printing = Poslano tiskalniku
ui-recovery-key-copied = Kopirano

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Desni kazalec
    .inline = desni kazalec
ui-finger-left-index = Levi kazalec
    .inline = levi kazalec
ui-finger-right-thumb = Desni palec
    .inline = desni palec
ui-finger-left-thumb = Levi palec
    .inline = levi palec
ui-finger-right-middle = Desni sredinec
    .inline = desni sredinec
ui-finger-left-middle = Levi sredinec
    .inline = levi sredinec
ui-finger-right-ring = Desni prstanec
    .inline = desni prstanec
ui-finger-left-ring = Levi prstanec
    .inline = levi prstanec
ui-finger-right-little = Desni mezinec
    .inline = desni mezinec
ui-finger-left-little = Levi mezinec
    .inline = levi mezinec

ui-fingerprint-place = Položite { $finger } na senzor.
ui-fingerprint-swipe = Povlecite { $finger } čez senzor.
ui-fingerprint-stage-passed = Dobro. Dvignite prst in ga znova položite.
ui-fingerprint-stage-passed-swipe = Dobro. Povlecite znova.
ui-fingerprint-retry = Branje ni uspelo. Poskusite znova.
ui-fingerprint-swipe-too-short = Povlecite malo počasneje.
ui-fingerprint-not-centered = Položite prst na sredino senzorja.
ui-fingerprint-remove-and-retry = Dvignite prst in poskusite znova.
ui-fingerprint-added = Prstni odtis je dodan.
ui-fingerprint-full = V bralniku ni več prostora za nov prstni odtis.
ui-fingerprint-disconnected = Bralnik prstnih odtisov se ne odziva več. Čez trenutek poskusite znova.
ui-fingerprint-duplicate = Ta prst je v bralniku že shranjen, verjetno iz sistema Windows ali drugega računa. Uporabite drug prst.
ui-fingerprint-failed = Prstnega odtisa ni bilo mogoče dodati. Poskusite znova.

## Sizes and times

ui-time-just-now = pravkar
ui-time-yesterday = Včeraj ob { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Prekliči
ui-dialog-close = Zapri
ui-dialog-back = Nazaj
ui-dialog-continue = Nadaljuj
ui-dialog-done = Končano

## Passphrases

ui-passphrase-field = Šifrirno geslo
ui-passphrase-confirm = Potrditev
ui-passphrase-type-again = Vnesite ga znova
ui-passphrase-length = { $min ->
    [one] Vsaj { $min } znak
    [two] Vsaj { $min } znaka
    [few] Vsaj { $min } znaki
   *[other] Vsaj { $min } znakov
}
ui-passphrase-mismatch = Šifrirni gesli se ne ujemata

## Encryption

ui-encryption-checking = Preverjanje

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Uporabite vsaj { $count } znak
    [two] Uporabite vsaj { $count } znaka
    [few] Uporabite vsaj { $count } znake
   *[other] Uporabite vsaj { $count } znakov
}
ui-password-strength-weak = Šibko. Daljša gesla iz več besed je težje uganiti.
ui-password-strength-fair = Zadovoljivo. Z nekaj dodatnimi znaki bo močnejše.
ui-password-strength-strong = Močno

## Color picker

ui-color-lightness = Svetlost
