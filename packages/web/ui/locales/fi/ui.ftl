## Window title bar buttons (screen-reader labels)

ui-window-minimize = Pienennä
ui-window-maximize = Suurenna
ui-window-close = Sulje

## Text editing context menu

ui-edit-cut = Leikkaa
ui-edit-copy = Kopioi
ui-edit-paste = Liitä
ui-edit-select-all = Valitse kaikki

## Form controls

ui-select-placeholder = Valitse
ui-password-show = Näytä salasana
ui-password-hide = Piilota salasana
ui-toast-dismiss = Sulje

## Media playback controls

ui-media-play = Toista
ui-media-pause = Keskeytä
ui-media-mute = Mykistä
ui-media-unmute = Poista mykistys
ui-media-volume = Äänenvoimakkuus
ui-media-position = Toistokohta

## Pictures in documents

ui-remote-images-hidden = Verkosta ladattavat kuvat on piilotettu
ui-remote-images-show = Näytä

## Splitting a drive between Windows and Luft

ui-split-space = Tila Luftille
ui-split-windows-size = { $size }, { $used } käytössä

## Recovery key

ui-recovery-key-label = Palautusavain { $key }
ui-recovery-key-save = Tallenna tiedostoon
ui-recovery-key-print = Tulosta
ui-recovery-key-copy = Kopioi
ui-recovery-key-saved = Tallennettu
ui-recovery-key-printing = Lähetetty tulostimeen
ui-recovery-key-copied = Kopioitu

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Oikea etusormi
    .inline = oikea etusormi
ui-finger-left-index = Vasen etusormi
    .inline = vasen etusormi
ui-finger-right-thumb = Oikea peukalo
    .inline = oikea peukalo
ui-finger-left-thumb = Vasen peukalo
    .inline = vasen peukalo
ui-finger-right-middle = Oikea keskisormi
    .inline = oikea keskisormi
ui-finger-left-middle = Vasen keskisormi
    .inline = vasen keskisormi
ui-finger-right-ring = Oikea nimetön
    .inline = oikea nimetön
ui-finger-left-ring = Vasen nimetön
    .inline = vasen nimetön
ui-finger-right-little = Oikea pikkusormi
    .inline = oikea pikkusormi
ui-finger-left-little = Vasen pikkusormi
    .inline = vasen pikkusormi

ui-fingerprint-place = Aseta { $finger } anturille.
ui-fingerprint-swipe = Vedä { $finger } anturin yli.
ui-fingerprint-stage-passed = Hyvä. Nosta sormi ja aseta se uudelleen.
ui-fingerprint-stage-passed-swipe = Hyvä. Vedä uudelleen.
ui-fingerprint-retry = Sormenjälkeä ei saatu luettua kunnolla. Yritä uudelleen.
ui-fingerprint-swipe-too-short = Vedä hieman hitaammin.
ui-fingerprint-not-centered = Aseta sormi anturin keskelle.
ui-fingerprint-remove-and-retry = Nosta sormi ja yritä uudelleen.
ui-fingerprint-added = Sormenjälki lisätty.
ui-fingerprint-full = Lukijaan ei mahdu enempää sormenjälkiä.
ui-fingerprint-disconnected = Sormenjälkilukija lakkasi vastaamasta. Yritä hetken päästä uudelleen.
ui-fingerprint-duplicate = Tämä sormi on jo tallennettu lukijaan, luultavasti Windowsissa tai toisella tilillä. Käytä toista sormea.
ui-fingerprint-failed = Sormenjälkeä ei voitu lisätä. Yritä uudelleen.

## Sizes and times

ui-time-just-now = juuri nyt
ui-time-yesterday = Eilen klo { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Peruuta
ui-dialog-close = Sulje
ui-dialog-back = Takaisin
ui-dialog-continue = Jatka
ui-dialog-done = Valmis

## Passphrases

ui-passphrase-field = Tunnuslause
ui-passphrase-confirm = Vahvista
ui-passphrase-type-again = Kirjoita uudelleen
ui-passphrase-length = { $min ->
    [one] Vähintään { $min } merkki
   *[other] Vähintään { $min } merkkiä
}
ui-passphrase-mismatch = Tunnuslauseet eivät täsmää

## Encryption

ui-encryption-checking = Tarkistetaan

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Käytä vähintään { $count } merkki
   *[other] Käytä vähintään { $count } merkkiä
}
ui-password-strength-weak = Heikko. Pidemmät, useista sanoista koostuvat salasanat ovat vaikeampia arvata.
ui-password-strength-fair = Kohtalainen. Muutama merkki lisää tekee siitä vahvemman.
ui-password-strength-strong = Vahva

## Color picker

ui-color-lightness = Vaaleus
