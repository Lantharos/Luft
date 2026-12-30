## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimizuoti
ui-window-maximize = Maksimizuoti
ui-window-close = Uždaryti

## Text editing context menu

ui-edit-cut = Iškirpti
ui-edit-copy = Kopijuoti
ui-edit-paste = Įklijuoti
ui-edit-select-all = Žymėti viską

## Form controls

ui-select-placeholder = Pasirinkite
ui-password-show = Rodyti slaptažodį
ui-password-hide = Slėpti slaptažodį
ui-toast-dismiss = Atmesti

## Media playback controls

ui-media-play = Leisti
ui-media-pause = Pristabdyti
ui-media-mute = Nutildyti
ui-media-unmute = Įjungti garsą
ui-media-volume = Garsumas
ui-media-position = Padėtis

## Pictures in documents

ui-remote-images-hidden = Paveikslėliai iš interneto paslėpti
ui-remote-images-show = Rodyti

## Splitting a drive between Windows and Luft

ui-split-space = Vieta sistemai Luft
ui-split-windows-size = { $size }, užimta { $used }

## Recovery key

ui-recovery-key-label = Atkūrimo raktas { $key }
ui-recovery-key-save = Įrašyti į failą
ui-recovery-key-print = Spausdinti
ui-recovery-key-copy = Kopijuoti
ui-recovery-key-saved = Įrašyta
ui-recovery-key-printing = Nusiųsta į spausdintuvą
ui-recovery-key-copied = Nukopijuota

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Dešinės rankos smilius
    .inline = dešinės rankos smilių
ui-finger-left-index = Kairės rankos smilius
    .inline = kairės rankos smilių
ui-finger-right-thumb = Dešinės rankos nykštys
    .inline = dešinės rankos nykštį
ui-finger-left-thumb = Kairės rankos nykštys
    .inline = kairės rankos nykštį
ui-finger-right-middle = Dešinės rankos didysis pirštas
    .inline = dešinės rankos didįjį pirštą
ui-finger-left-middle = Kairės rankos didysis pirštas
    .inline = kairės rankos didįjį pirštą
ui-finger-right-ring = Dešinės rankos bevardis pirštas
    .inline = dešinės rankos bevardį pirštą
ui-finger-left-ring = Kairės rankos bevardis pirštas
    .inline = kairės rankos bevardį pirštą
ui-finger-right-little = Dešinės rankos mažylis
    .inline = dešinės rankos mažylį
ui-finger-left-little = Kairės rankos mažylis
    .inline = kairės rankos mažylį

ui-fingerprint-place = Uždėkite { $finger } ant jutiklio.
ui-fingerprint-swipe = Perbraukite { $finger } per jutiklį.
ui-fingerprint-stage-passed = Gerai. Pakelkite pirštą ir vėl jį uždėkite.
ui-fingerprint-stage-passed-swipe = Gerai. Perbraukite dar kartą.
ui-fingerprint-retry = Nepavyko gerai nuskaityti. Bandykite dar kartą.
ui-fingerprint-swipe-too-short = Braukite šiek tiek lėčiau.
ui-fingerprint-not-centered = Uždėkite pirštą jutiklio viduryje.
ui-fingerprint-remove-and-retry = Pakelkite pirštą ir bandykite dar kartą.
ui-fingerprint-added = Piršto atspaudas pridėtas.
ui-fingerprint-full = Skaitytuve nebeliko vietos dar vienam piršto atspaudui.
ui-fingerprint-disconnected = Piršto atspaudų skaitytuvas nustojo atsakyti. Po akimirkos bandykite dar kartą.
ui-fingerprint-duplicate = Šis pirštas skaitytuve jau įrašytas, tikriausiai per Windows ar kitą paskyrą. Naudokite kitą pirštą.
ui-fingerprint-failed = Nepavyko pridėti šio piršto atspaudo. Bandykite dar kartą.

## Sizes and times

ui-time-just-now = ką tik
ui-time-yesterday = Vakar { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Atšaukti
ui-dialog-close = Uždaryti
ui-dialog-back = Atgal
ui-dialog-continue = Tęsti
ui-dialog-done = Atlikta

## Passphrases

ui-passphrase-field = Slaptafrazė
ui-passphrase-confirm = Patvirtinti
ui-passphrase-type-again = Įveskite dar kartą
ui-passphrase-length = { $min ->
    [one] Bent { $min } simbolis
    [few] Bent { $min } simboliai
    [many] Bent { $min } simbolio
   *[other] Bent { $min } simbolių
}
ui-passphrase-mismatch = Slaptafrazės nesutampa

## Encryption

ui-encryption-checking = Tikrinama

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Naudokite bent { $count } simbolį
    [few] Naudokite bent { $count } simbolius
    [many] Naudokite bent { $count } simbolio
   *[other] Naudokite bent { $count } simbolių
}
ui-password-strength-weak = Silpnas. Ilgesnius, iš kelių žodžių sudarytus slaptažodžius sunkiau atspėti.
ui-password-strength-fair = Vidutinis. Pridėjus dar kelis simbolius, jis taps stipresnis.
ui-password-strength-strong = Stiprus

## Color picker

ui-color-lightness = Šviesumas
