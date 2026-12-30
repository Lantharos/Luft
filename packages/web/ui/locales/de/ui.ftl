## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimieren
ui-window-maximize = Maximieren
ui-window-close = Schließen

## Text editing context menu

ui-edit-cut = Ausschneiden
ui-edit-copy = Kopieren
ui-edit-paste = Einfügen
ui-edit-select-all = Alles auswählen

## Form controls

ui-select-placeholder = Auswählen
ui-password-show = Passwort anzeigen
ui-password-hide = Passwort ausblenden
ui-toast-dismiss = Schließen

## Media playback controls

ui-media-play = Wiedergeben
ui-media-pause = Pausieren
ui-media-mute = Stummschalten
ui-media-unmute = Stummschaltung aufheben
ui-media-volume = Lautstärke
ui-media-position = Position

## Pictures in documents

ui-remote-images-hidden = Bilder aus dem Internet sind ausgeblendet
ui-remote-images-show = Anzeigen

## Splitting a drive between Windows and Luft

ui-split-space = Speicherplatz für Luft
ui-split-windows-size = { $size }, { $used } belegt

## Recovery key

ui-recovery-key-label = Wiederherstellungsschlüssel { $key }
ui-recovery-key-save = In Datei speichern
ui-recovery-key-print = Drucken
ui-recovery-key-copy = Kopieren
ui-recovery-key-saved = Gespeichert
ui-recovery-key-printing = An den Drucker gesendet
ui-recovery-key-copied = Kopiert

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Rechter Zeigefinger
    .inline = rechten Zeigefinger
ui-finger-left-index = Linker Zeigefinger
    .inline = linken Zeigefinger
ui-finger-right-thumb = Rechter Daumen
    .inline = rechten Daumen
ui-finger-left-thumb = Linker Daumen
    .inline = linken Daumen
ui-finger-right-middle = Rechter Mittelfinger
    .inline = rechten Mittelfinger
ui-finger-left-middle = Linker Mittelfinger
    .inline = linken Mittelfinger
ui-finger-right-ring = Rechter Ringfinger
    .inline = rechten Ringfinger
ui-finger-left-ring = Linker Ringfinger
    .inline = linken Ringfinger
ui-finger-right-little = Rechter kleiner Finger
    .inline = rechten kleinen Finger
ui-finger-left-little = Linker kleiner Finger
    .inline = linken kleinen Finger

ui-fingerprint-place = Leg deinen { $finger } auf den Sensor.
ui-fingerprint-swipe = Zieh deinen { $finger } über den Sensor.
ui-fingerprint-stage-passed = Gut. Heb den Finger an und leg ihn wieder auf.
ui-fingerprint-stage-passed-swipe = Gut. Zieh noch einmal.
ui-fingerprint-retry = Das wurde nicht gut erkannt. Versuch es noch einmal.
ui-fingerprint-swipe-too-short = Zieh etwas langsamer.
ui-fingerprint-not-centered = Leg den Finger mittig auf den Sensor.
ui-fingerprint-remove-and-retry = Heb den Finger an und versuch es noch einmal.
ui-fingerprint-added = Fingerabdruck hinzugefügt.
ui-fingerprint-full = Auf dem Sensor ist kein Platz mehr für einen weiteren Fingerabdruck.
ui-fingerprint-disconnected = Der Fingerabdrucksensor reagiert nicht mehr. Versuch es gleich noch einmal.
ui-fingerprint-duplicate = Dieser Finger ist auf dem Sensor bereits gespeichert, wahrscheinlich von Windows oder einem anderen Konto. Verwende einen anderen Finger.
ui-fingerprint-failed = Dieser Fingerabdruck konnte nicht hinzugefügt werden. Versuch es noch einmal.

## Sizes and times

ui-time-just-now = gerade eben
ui-time-yesterday = Gestern, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Abbrechen
ui-dialog-close = Schließen
ui-dialog-back = Zurück
ui-dialog-continue = Weiter
ui-dialog-done = Fertig

## Passphrases

ui-passphrase-field = Passphrase
ui-passphrase-confirm = Bestätigen
ui-passphrase-type-again = Erneut eingeben
ui-passphrase-length = { $min ->
    [one] Mindestens { $min } Zeichen
   *[other] Mindestens { $min } Zeichen
}
ui-passphrase-mismatch = Die Passphrasen stimmen nicht überein

## Encryption

ui-encryption-checking = Wird geprüft

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Mindestens { $count } Zeichen verwenden
   *[other] Mindestens { $count } Zeichen verwenden
}
ui-password-strength-weak = Schwach. Längere Passwörter aus mehreren Wörtern sind schwerer zu erraten.
ui-password-strength-fair = Mittel. Ein paar Zeichen mehr machen es stärker.
ui-password-strength-strong = Stark

## Color picker

ui-color-lightness = Helligkeit
