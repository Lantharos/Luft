## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimalizovať
ui-window-maximize = Maximalizovať
ui-window-close = Zavrieť

## Text editing context menu

ui-edit-cut = Vystrihnúť
ui-edit-copy = Kopírovať
ui-edit-paste = Prilepiť
ui-edit-select-all = Vybrať všetko

## Form controls

ui-select-placeholder = Vybrať
ui-password-show = Zobraziť heslo
ui-password-hide = Skryť heslo
ui-toast-dismiss = Zavrieť

## Media playback controls

ui-media-play = Prehrať
ui-media-pause = Pozastaviť
ui-media-mute = Stlmiť
ui-media-unmute = Zrušiť stlmenie
ui-media-volume = Hlasitosť
ui-media-position = Pozícia

## Pictures in documents

ui-remote-images-hidden = Obrázky z webu sú skryté
ui-remote-images-show = Zobraziť

## Splitting a drive between Windows and Luft

ui-split-space = Miesto pre Luft
ui-split-windows-size = { $size }, využité { $used }

## Recovery key

ui-recovery-key-label = Kľúč na obnovenie { $key }
ui-recovery-key-save = Uložiť do súboru
ui-recovery-key-print = Tlačiť
ui-recovery-key-copy = Kopírovať
ui-recovery-key-saved = Uložené
ui-recovery-key-printing = Odoslané do tlačiarne
ui-recovery-key-copied = Skopírované

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Pravý ukazovák
    .inline = pravý ukazovák
ui-finger-left-index = Ľavý ukazovák
    .inline = ľavý ukazovák
ui-finger-right-thumb = Pravý palec
    .inline = pravý palec
ui-finger-left-thumb = Ľavý palec
    .inline = ľavý palec
ui-finger-right-middle = Pravý prostredník
    .inline = pravý prostredník
ui-finger-left-middle = Ľavý prostredník
    .inline = ľavý prostredník
ui-finger-right-ring = Pravý prstenník
    .inline = pravý prstenník
ui-finger-left-ring = Ľavý prstenník
    .inline = ľavý prstenník
ui-finger-right-little = Pravý malíček
    .inline = pravý malíček
ui-finger-left-little = Ľavý malíček
    .inline = ľavý malíček

ui-fingerprint-place = Priložte { $finger } na snímač.
ui-fingerprint-swipe = Potiahnite { $finger } po snímači.
ui-fingerprint-stage-passed = Dobre. Zdvihnite prst a priložte ho znova.
ui-fingerprint-stage-passed-swipe = Dobre. Potiahnite ešte raz.
ui-fingerprint-retry = Odtlačok sa nepodarilo prečítať. Skúste to znova.
ui-fingerprint-swipe-too-short = Potiahnite trochu pomalšie.
ui-fingerprint-not-centered = Priložte prst na stred snímača.
ui-fingerprint-remove-and-retry = Zdvihnite prst a skúste to znova.
ui-fingerprint-added = Odtlačok prsta bol pridaný.
ui-fingerprint-full = Snímač už nemá miesto na ďalší odtlačok prsta.
ui-fingerprint-disconnected = Snímač odtlačkov prstov prestal odpovedať. Chvíľu počkajte a skúste to znova.
ui-fingerprint-duplicate = Snímač už má tento prst uložený, pravdepodobne zo systému Windows alebo z iného účtu. Použite iný prst.
ui-fingerprint-failed = Tento odtlačok prsta sa nepodarilo pridať. Skúste to znova.

## Sizes and times

ui-time-just-now = práve teraz
ui-time-yesterday = Včera { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Zrušiť
ui-dialog-close = Zavrieť
ui-dialog-back = Späť
ui-dialog-continue = Pokračovať
ui-dialog-done = Hotovo

## Passphrases

ui-passphrase-field = Prístupová fráza
ui-passphrase-confirm = Potvrdenie
ui-passphrase-type-again = Zadajte ho znova
ui-passphrase-length = { $min ->
    [one] Aspoň { $min } znak
    [few] Aspoň { $min } znaky
    [many] Aspoň { $min } znaku
   *[other] Aspoň { $min } znakov
}
ui-passphrase-mismatch = Prístupové frázy sa nezhodujú

## Encryption

ui-encryption-checking = Kontroluje sa

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Použite aspoň { $count } znak
    [few] Použite aspoň { $count } znaky
    [many] Použite aspoň { $count } znaku
   *[other] Použite aspoň { $count } znakov
}
ui-password-strength-weak = Slabé. Dlhšie heslá zložené z viacerých slov sa ťažšie uhádnu.
ui-password-strength-fair = Priemerné. Niekoľko ďalších znakov ho posilní.
ui-password-strength-strong = Silné

## Color picker

ui-color-lightness = Svetlosť
