## Window title bar buttons (screen-reader labels)

ui-window-minimize = Riduci a icona
ui-window-maximize = Ingrandisci
ui-window-close = Chiudi

## Text editing context menu

ui-edit-cut = Taglia
ui-edit-copy = Copia
ui-edit-paste = Incolla
ui-edit-select-all = Seleziona tutto

## Form controls

ui-select-placeholder = Scegli
ui-password-show = Mostra password
ui-password-hide = Nascondi password
ui-toast-dismiss = Ignora

## Media playback controls

ui-media-play = Riproduci
ui-media-pause = Pausa
ui-media-mute = Disattiva audio
ui-media-unmute = Riattiva audio
ui-media-volume = Volume
ui-media-position = Posizione

## Pictures in documents

ui-remote-images-hidden = Le immagini dal web sono nascoste
ui-remote-images-show = Mostra

## Splitting a drive between Windows and Luft

ui-split-space = Spazio per Luft
ui-split-windows-size = { $size }, { $used } in uso

## Recovery key

ui-recovery-key-label = Chiave di ripristino { $key }
ui-recovery-key-save = Salva in un file
ui-recovery-key-print = Stampa
ui-recovery-key-copy = Copia
ui-recovery-key-saved = Salvata
ui-recovery-key-printing = Inviata alla stampante
ui-recovery-key-copied = Copiata

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Indice destro
    .inline = l’indice destro
ui-finger-left-index = Indice sinistro
    .inline = l’indice sinistro
ui-finger-right-thumb = Pollice destro
    .inline = il pollice destro
ui-finger-left-thumb = Pollice sinistro
    .inline = il pollice sinistro
ui-finger-right-middle = Medio destro
    .inline = il medio destro
ui-finger-left-middle = Medio sinistro
    .inline = il medio sinistro
ui-finger-right-ring = Anulare destro
    .inline = l’anulare destro
ui-finger-left-ring = Anulare sinistro
    .inline = l’anulare sinistro
ui-finger-right-little = Mignolo destro
    .inline = il mignolo destro
ui-finger-left-little = Mignolo sinistro
    .inline = il mignolo sinistro

ui-fingerprint-place = Appoggia { $finger } sul sensore.
ui-fingerprint-swipe = Fai scorrere { $finger } sul sensore.
ui-fingerprint-stage-passed = Bene. Solleva il dito, poi appoggialo di nuovo.
ui-fingerprint-stage-passed-swipe = Bene. Fallo scorrere di nuovo.
ui-fingerprint-retry = La lettura non è riuscita. Riprova.
ui-fingerprint-swipe-too-short = Fai scorrere il dito un po’ più lentamente.
ui-fingerprint-not-centered = Centra il dito sul sensore.
ui-fingerprint-remove-and-retry = Solleva il dito e riprova.
ui-fingerprint-added = Impronta aggiunta.
ui-fingerprint-full = Il lettore non ha più spazio per altre impronte.
ui-fingerprint-disconnected = Il lettore di impronte ha smesso di rispondere. Riprova tra poco.
ui-fingerprint-duplicate = Il lettore ha già salvato questo dito, probabilmente da Windows o da un altro account. Usa un dito diverso.
ui-fingerprint-failed = Impossibile aggiungere questa impronta. Riprova.

## Sizes and times

ui-time-just-now = adesso
ui-time-yesterday = Ieri, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Annulla
ui-dialog-close = Chiudi
ui-dialog-back = Indietro
ui-dialog-continue = Continua
ui-dialog-done = Fine

## Passphrases

ui-passphrase-field = Passphrase
ui-passphrase-confirm = Conferma
ui-passphrase-type-again = Digitalo di nuovo
ui-passphrase-length = { $min ->
    [one] Almeno { $min } carattere
   *[other] Almeno { $min } caratteri
}
ui-passphrase-mismatch = Le passphrase non corrispondono

## Encryption

ui-encryption-checking = Verifica

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Usa almeno { $count } carattere
   *[other] Usa almeno { $count } caratteri
}
ui-password-strength-weak = Debole. Le password più lunghe, fatte di più parole, sono più difficili da indovinare.
ui-password-strength-fair = Discreta. Qualche carattere in più la rende più sicura.
ui-password-strength-strong = Sicura

## Color picker

ui-color-lightness = Luminosità
