## Window title bar buttons (screen-reader labels)

ui-window-minimize = Kis méret
ui-window-maximize = Teljes méret
ui-window-close = Bezárás

## Text editing context menu

ui-edit-cut = Kivágás
ui-edit-copy = Másolás
ui-edit-paste = Beillesztés
ui-edit-select-all = Összes kijelölése

## Form controls

ui-select-placeholder = Válasszon
ui-password-show = Jelszó megjelenítése
ui-password-hide = Jelszó elrejtése
ui-toast-dismiss = Bezárás

## Media playback controls

ui-media-play = Lejátszás
ui-media-pause = Szünet
ui-media-mute = Némítás
ui-media-unmute = Némítás feloldása
ui-media-volume = Hangerő
ui-media-position = Pozíció

## Pictures in documents

ui-remote-images-hidden = Az internetről származó képek rejtve vannak
ui-remote-images-show = Megjelenítés

## Splitting a drive between Windows and Luft

ui-split-space = Hely a Luft számára
ui-split-windows-size = { $size }, ebből foglalt: { $used }

## Recovery key

ui-recovery-key-label = Helyreállítási kulcs: { $key }
ui-recovery-key-save = Mentés fájlba
ui-recovery-key-print = Nyomtatás
ui-recovery-key-copy = Másolás
ui-recovery-key-saved = Mentve
ui-recovery-key-printing = Elküldve a nyomtatóra
ui-recovery-key-copied = Másolva

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Jobb mutatóujj
    .inline = a jobb mutatóujját
ui-finger-left-index = Bal mutatóujj
    .inline = a bal mutatóujját
ui-finger-right-thumb = Jobb hüvelykujj
    .inline = a jobb hüvelykujját
ui-finger-left-thumb = Bal hüvelykujj
    .inline = a bal hüvelykujját
ui-finger-right-middle = Jobb középső ujj
    .inline = a jobb középső ujját
ui-finger-left-middle = Bal középső ujj
    .inline = a bal középső ujját
ui-finger-right-ring = Jobb gyűrűsujj
    .inline = a jobb gyűrűsujját
ui-finger-left-ring = Bal gyűrűsujj
    .inline = a bal gyűrűsujját
ui-finger-right-little = Jobb kisujj
    .inline = a jobb kisujját
ui-finger-left-little = Bal kisujj
    .inline = a bal kisujját

ui-fingerprint-place = Helyezze { $finger } az érzékelőre.
ui-fingerprint-swipe = Húzza végig { $finger } az érzékelőn.
ui-fingerprint-stage-passed = Rendben. Emelje fel az ujját, majd helyezze vissza.
ui-fingerprint-stage-passed-swipe = Rendben. Húzza végig újra.
ui-fingerprint-retry = Ez nem sikerült jól. Próbálja újra.
ui-fingerprint-swipe-too-short = Húzza végig egy kicsit lassabban.
ui-fingerprint-not-centered = Helyezze az ujját az érzékelő közepére.
ui-fingerprint-remove-and-retry = Emelje fel az ujját, és próbálja újra.
ui-fingerprint-added = Ujjlenyomat hozzáadva.
ui-fingerprint-full = Az olvasón nem fér el több ujjlenyomat.
ui-fingerprint-disconnected = Az ujjlenyomat-olvasó nem válaszol. Próbálja újra egy pillanat múlva.
ui-fingerprint-duplicate = Ez az ujj már el van mentve az olvasón, valószínűleg a Windows vagy egy másik fiók mentette el. Használjon egy másik ujjat.
ui-fingerprint-failed = Nem sikerült hozzáadni ezt az ujjlenyomatot. Próbálja újra.

## Sizes and times

ui-time-just-now = épp most
ui-time-yesterday = Tegnap { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Mégse
ui-dialog-close = Bezárás
ui-dialog-back = Vissza
ui-dialog-continue = Tovább
ui-dialog-done = Kész

## Passphrases

ui-passphrase-field = Jelmondat
ui-passphrase-confirm = Megerősítés
ui-passphrase-type-again = Írja be újra
ui-passphrase-length = { $min ->
    [one] Legalább { $min } karakter
   *[other] Legalább { $min } karakter
}
ui-passphrase-mismatch = A jelmondatok nem egyeznek

## Encryption

ui-encryption-checking = Ellenőrzés

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Legalább { $count } karaktert használjon
   *[other] Legalább { $count } karaktert használjon
}
ui-password-strength-weak = Gyenge. A több szóból álló, hosszabb jelszavakat nehezebb kitalálni.
ui-password-strength-fair = Közepes. Néhány további karakterrel erősebb lesz.
ui-password-strength-strong = Erős

## Color picker

ui-color-lightness = Világosság
