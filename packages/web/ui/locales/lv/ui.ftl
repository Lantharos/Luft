## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimizēt
ui-window-maximize = Maksimizēt
ui-window-close = Aizvērt

## Text editing context menu

ui-edit-cut = Izgriezt
ui-edit-copy = Kopēt
ui-edit-paste = Ielīmēt
ui-edit-select-all = Atlasīt visu

## Form controls

ui-select-placeholder = Izvēlēties
ui-password-show = Rādīt paroli
ui-password-hide = Slēpt paroli
ui-toast-dismiss = Aizvērt

## Media playback controls

ui-media-play = Atskaņot
ui-media-pause = Pauzēt
ui-media-mute = Izslēgt skaņu
ui-media-unmute = Ieslēgt skaņu
ui-media-volume = Skaļums
ui-media-position = Pozīcija

## Pictures in documents

ui-remote-images-hidden = Attēli no tīmekļa ir paslēpti
ui-remote-images-show = Rādīt

## Splitting a drive between Windows and Luft

ui-split-space = Vieta sistēmai Luft
ui-split-windows-size = { $size }, izmantoti { $used }

## Recovery key

ui-recovery-key-label = Atkopšanas atslēga { $key }
ui-recovery-key-save = Saglabāt failā
ui-recovery-key-print = Drukāt
ui-recovery-key-copy = Kopēt
ui-recovery-key-saved = Saglabāta
ui-recovery-key-printing = Nosūtīta printerim
ui-recovery-key-copied = Nokopēta

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Labais rādītājpirksts
    .inline = labo rādītājpirkstu
ui-finger-left-index = Kreisais rādītājpirksts
    .inline = kreiso rādītājpirkstu
ui-finger-right-thumb = Labais īkšķis
    .inline = labo īkšķi
ui-finger-left-thumb = Kreisais īkšķis
    .inline = kreiso īkšķi
ui-finger-right-middle = Labais vidējais pirksts
    .inline = labo vidējo pirkstu
ui-finger-left-middle = Kreisais vidējais pirksts
    .inline = kreiso vidējo pirkstu
ui-finger-right-ring = Labais zeltnesis
    .inline = labo zeltnesi
ui-finger-left-ring = Kreisais zeltnesis
    .inline = kreiso zeltnesi
ui-finger-right-little = Labais mazais pirkstiņš
    .inline = labo mazo pirkstiņu
ui-finger-left-little = Kreisais mazais pirkstiņš
    .inline = kreiso mazo pirkstiņu

ui-fingerprint-place = Novietojiet { $finger } uz sensora.
ui-fingerprint-swipe = Pārvelciet ar { $finger } pāri sensoram.
ui-fingerprint-stage-passed = Labi. Paceliet pirkstu un novietojiet to vēlreiz.
ui-fingerprint-stage-passed-swipe = Labi. Pārvelciet vēlreiz.
ui-fingerprint-retry = Neizdevās labi nolasīt. Mēģiniet vēlreiz.
ui-fingerprint-swipe-too-short = Pārvelciet nedaudz lēnāk.
ui-fingerprint-not-centered = Novietojiet pirkstu sensora vidū.
ui-fingerprint-remove-and-retry = Paceliet pirkstu un mēģiniet vēlreiz.
ui-fingerprint-added = Pirksta nospiedums pievienots.
ui-fingerprint-full = Lasītājā vairs nav vietas jaunam pirksta nospiedumam.
ui-fingerprint-disconnected = Pirkstu nospiedumu lasītājs vairs neatbild. Pēc brīža mēģiniet vēlreiz.
ui-fingerprint-duplicate = Šis pirksts lasītājā jau ir saglabāts, iespējams, no Windows vai cita konta. Izmantojiet citu pirkstu.
ui-fingerprint-failed = Šo pirksta nospiedumu neizdevās pievienot. Mēģiniet vēlreiz.

## Sizes and times

ui-time-just-now = tikko
ui-time-yesterday = Vakar { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Atcelt
ui-dialog-close = Aizvērt
ui-dialog-back = Atpakaļ
ui-dialog-continue = Turpināt
ui-dialog-done = Gatavs

## Passphrases

ui-passphrase-field = Paroles frāze
ui-passphrase-confirm = Apstiprināt
ui-passphrase-type-again = Ievadiet vēlreiz
ui-passphrase-length = { $min ->
    [zero] Vismaz { $min } rakstzīmes
    [one] Vismaz { $min } rakstzīme
   *[other] Vismaz { $min } rakstzīmes
}
ui-passphrase-mismatch = Paroles frāzes nesakrīt

## Encryption

ui-encryption-checking = Notiek pārbaude

## Password strength

ui-password-strength-minimum = { $count ->
    [zero] Izmantojiet vismaz { $count } rakstzīmes
    [one] Izmantojiet vismaz { $count } rakstzīmi
   *[other] Izmantojiet vismaz { $count } rakstzīmes
}
ui-password-strength-weak = Vāja. Garākas paroles ar vairākiem vārdiem ir grūtāk uzminēt.
ui-password-strength-fair = Pieņemama. Dažas papildu rakstzīmes to padarīs stiprāku.
ui-password-strength-strong = Stipra

## Color picker

ui-color-lightness = Gaišums
