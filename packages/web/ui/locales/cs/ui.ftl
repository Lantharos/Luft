## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimalizovat
ui-window-maximize = Maximalizovat
ui-window-close = Zavřít

## Text editing context menu

ui-edit-cut = Vyjmout
ui-edit-copy = Kopírovat
ui-edit-paste = Vložit
ui-edit-select-all = Vybrat vše

## Form controls

ui-select-placeholder = Vyberte
ui-password-show = Zobrazit heslo
ui-password-hide = Skrýt heslo
ui-toast-dismiss = Zavřít

## Media playback controls

ui-media-play = Přehrát
ui-media-pause = Pozastavit
ui-media-mute = Ztlumit
ui-media-unmute = Zrušit ztlumení
ui-media-volume = Hlasitost
ui-media-position = Pozice

## Pictures in documents

ui-remote-images-hidden = Obrázky z webu jsou skryté
ui-remote-images-show = Zobrazit

## Splitting a drive between Windows and Luft

ui-split-space = Místo pro Luft
ui-split-windows-size = { $size }, využito { $used }

## Recovery key

ui-recovery-key-label = Obnovovací klíč { $key }
ui-recovery-key-save = Uložit do souboru
ui-recovery-key-print = Vytisknout
ui-recovery-key-copy = Kopírovat
ui-recovery-key-saved = Uloženo
ui-recovery-key-printing = Odesláno do tiskárny
ui-recovery-key-copied = Zkopírováno

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Pravý ukazováček
    .inline = pravým ukazováčkem
ui-finger-left-index = Levý ukazováček
    .inline = levým ukazováčkem
ui-finger-right-thumb = Pravý palec
    .inline = pravým palcem
ui-finger-left-thumb = Levý palec
    .inline = levým palcem
ui-finger-right-middle = Pravý prostředníček
    .inline = pravým prostředníčkem
ui-finger-left-middle = Levý prostředníček
    .inline = levým prostředníčkem
ui-finger-right-ring = Pravý prsteníček
    .inline = pravým prsteníčkem
ui-finger-left-ring = Levý prsteníček
    .inline = levým prsteníčkem
ui-finger-right-little = Pravý malíček
    .inline = pravým malíčkem
ui-finger-left-little = Levý malíček
    .inline = levým malíčkem

ui-fingerprint-place = Dotkněte se snímače { $finger }.
ui-fingerprint-swipe = Přejeďte { $finger } po snímači.
ui-fingerprint-stage-passed = Dobře. Zvedněte prst a přiložte ho znovu.
ui-fingerprint-stage-passed-swipe = Dobře. Přejeďte znovu.
ui-fingerprint-retry = Otisk se nepodařilo přečíst. Zkuste to znovu.
ui-fingerprint-swipe-too-short = Přejeďte trochu pomaleji.
ui-fingerprint-not-centered = Přiložte prst doprostřed snímače.
ui-fingerprint-remove-and-retry = Zvedněte prst a zkuste to znovu.
ui-fingerprint-added = Otisk prstu byl přidán.
ui-fingerprint-full = Ve čtečce už není místo pro další otisk prstu.
ui-fingerprint-disconnected = Čtečka otisků prstů přestala odpovídat. Zkuste to za chvíli znovu.
ui-fingerprint-duplicate = Čtečka už má tento prst uložený, nejspíš ze systému Windows nebo z jiného účtu. Použijte jiný prst.
ui-fingerprint-failed = Tento otisk prstu se nepodařilo přidat. Zkuste to znovu.

## Sizes and times

ui-time-just-now = právě teď
ui-time-yesterday = Včera { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Zrušit
ui-dialog-close = Zavřít
ui-dialog-back = Zpět
ui-dialog-continue = Pokračovat
ui-dialog-done = Hotovo

## Passphrases

ui-passphrase-field = Heslo k disku
ui-passphrase-confirm = Potvrzení
ui-passphrase-type-again = Zadejte ho znovu
ui-passphrase-length = { $min ->
    [one] Alespoň { $min } znak
    [few] Alespoň { $min } znaky
    [many] Alespoň { $min } znaku
   *[other] Alespoň { $min } znaků
}
ui-passphrase-mismatch = Hesla k disku se neshodují

## Encryption

ui-encryption-checking = Kontrola

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Použijte alespoň { $count } znak
    [few] Použijte alespoň { $count } znaky
    [many] Použijte alespoň { $count } znaku
   *[other] Použijte alespoň { $count } znaků
}
ui-password-strength-weak = Slabé. Delší hesla složená z více slov se hůř uhodnou.
ui-password-strength-fair = Přijatelné. Pár dalších znaků ho posílí.
ui-password-strength-strong = Silné

## Color picker

ui-color-lightness = Světlost
