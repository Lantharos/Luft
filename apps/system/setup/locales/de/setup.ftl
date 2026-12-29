## Buttons used across steps

setup-continue = Weiter
setup-back = Zurück
setup-cancel = Abbrechen
setup-not-now = Nicht jetzt
setup-try-again = Erneut versuchen
setup-restart = Neu starten
setup-restart-now = Jetzt neu starten
setup-restart-later = Später neu starten
setup-saving = Wird gespeichert

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Luft wird installiert
setup-installing-progress = Wird installiert, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Suchen
setup-picker-no-match = Keine Treffer

## Welcome step: language, keyboard and time zone

setup-region-title = Willkommen bei Luft
setup-region-language = Sprache
setup-region-keyboard = Tastatur
setup-region-time-zone = Zeitzone
setup-region-intro-guessed-computer = Richten wir alles ein. Wir haben das anhand deines Computers erkannt, ändere einfach, was nicht passt.
setup-region-intro-guessed = Richten wir alles ein. Wir haben { $guesses } erkannt, ändere einfach, was nicht passt.
setup-region-guess-from-computer = deine { $fields } anhand deines Computers
setup-region-guess-from-network = deine { $fields } anhand deines Netzwerks
setup-region-field-language = Sprache
setup-region-field-keyboard = Tastatur
setup-region-field-time-zone = Zeitzone

## Where Luft goes

setup-destination-choose-title = Wohin soll Luft?
setup-destination-choose-description = Wähl, wie Luft auf diesen Computer passt. Nichts ändert sich, bevor du bestätigst.
setup-destination-alongside-title = Platz neben Windows schaffen
setup-destination-alongside-description = Windows wird verkleinert, um Platz für Luft zu machen. Deine Dateien in Windows bleiben, wie sie sind.
setup-destination-whole-title = Datenträger wählen
setup-destination-whole-description = Luft nutzt den ganzen Datenträger. Alles darauf wird gelöscht.
setup-destination-custom-title = Platz für Luft wählen
setup-destination-custom-description = Teil deine Datenträger in der App Datenträger nach deinen Wünschen auf.
setup-destination-meet-title = Neben Windows
setup-destination-meet-description = Meet Luft hat schon Platz gemacht, Windows bleibt also genau, wie es ist.
setup-destination-meet-drive-title = Auf { $drive }
setup-destination-meet-drive-description = Meet Luft hat schon Platz auf einem anderen Datenträger gemacht, und Luft startet von dort mit eigenen Startdateien.
setup-destination-looking = Datenträger werden geprüft

setup-destination-meet-choice = Neben Windows
setup-destination-meet-choice-description = Die { $size } nutzen, die Meet Luft neben Windows freigemacht hat.
setup-destination-meet-drive-choice = Auf { $drive }
setup-destination-meet-drive-choice-description = Die { $size } nutzen, die Meet Luft auf { $drive } freigemacht hat.
setup-destination-alongside-choice = Neben { $windows }
setup-destination-alongside-choice-description = Windows und seine Dateien behalten und Luft einen Teil des Datenträgers geben.
setup-destination-whole-choice = Ganzen Datenträger verwenden
setup-destination-whole-choice-description = Einen Datenträger löschen und ihn ganz Luft geben.
setup-destination-try-choice = Luft nur ausprobieren
setup-destination-custom-choice = Benutzerdefiniert
setup-destination-custom-choice-description = Partitionen selbst in der App Datenträger einteilen.

setup-destination-more-options = Weitere Optionen
setup-destination-starting = Wird gestartet
setup-destination-install = Luft installieren

## Confirming where Luft goes

setup-confirm-erase-title = { $drive } löschen?
setup-confirm-shrink-title = Windows auf { $size } verkleinern?
setup-confirm-meet-title = Luft neben Windows installieren?
setup-confirm-meet-drive-title = Luft auf { $drive } installieren?
setup-confirm-free-title = Luft im freien Speicherplatz installieren?
setup-confirm-erase-description = Alles auf diesem Datenträger wird endgültig gelöscht, auch andere Systeme und Dateien.
setup-confirm-install-description = Luft beginnt sofort mit dem Kopieren. Währenddessen kannst du dein Konto einrichten.
setup-confirm-erase = Löschen und installieren
setup-confirm-install = Installieren

## Making room next to Windows

setup-alongside-hint = Zieh, um { $drive } zwischen Windows und Luft aufzuteilen. Windows behält alle seine Dateien und etwas Platz zum Wachsen.
setup-windows-bitlocker = Windows hält diesen Datenträger mit BitLocker gesperrt, daher kann Luft dort keinen Platz schaffen. Schalte in Windows die Geräteverschlüsselung aus oder verkleinere den Datenträger in der Datenträgerverwaltung und wähl den freien Speicherplatz unter „Benutzerdefiniert“.
setup-windows-hibernated = Windows ist im Ruhezustand oder wurde mit Schnellstart heruntergefahren, daher kann sein Datenträger nicht sicher geändert werden. Starte Windows, halte Umschalt gedrückt, während du „Herunterfahren“ wählst, und starte dann Luft erneut.
setup-windows-dirty = Der Datenträger von Windows muss erst kurz geprüft werden. Starte Windows, starte es einmal neu und starte dann Luft erneut.
setup-windows-full = Windows braucht fast seinen ganzen Datenträger. Gib in Windows etwa { $size } frei und starte dann Luft erneut.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Was du in Windows eingepackt hast, { $size }, wird in deinem neuen Konto ausgepackt.

## Windows options

setup-windows-fast-startup = Schnellstart in Windows ausschalten
setup-windows-fast-startup-description = Windows fährt dann vollständig herunter, sodass Sound, WLAN und Bluetooth in Luft frisch starten und sein Datenträger zugänglich bleibt.
setup-windows-clock = Uhrzeit in beiden richtig halten
setup-windows-bluetooth = Bluetooth-Geräte mitnehmen
setup-windows-bluetooth-description = { $count ->
    [one] { $count } in Windows gekoppeltes Gerät funktioniert in Luft, ohne es neu zu koppeln.
   *[other] { $count } in Windows gekoppelte Geräte funktionieren in Luft, ohne sie neu zu koppeln.
}

## Choosing a drive

setup-drives-label = Datenträger
setup-drives-none = Es gibt keinen Datenträger, den Luft verwenden kann. Schließ einen an und such erneut.
setup-drive-has-systems = Mit { $systems }
setup-drive-empty = Leer
setup-drive-partitions = { $count ->
    [one] { $count } Partition
   *[other] { $count } Partitionen
}

## Custom space

setup-custom-open-disks = Datenträger öffnen
setup-custom-looking = Wird gesucht
setup-custom-look-again = Erneut suchen
setup-custom-free-label = Freier Speicherplatz
setup-custom-free-space = { $size } freier Speicherplatz
setup-custom-on-drive = Auf { $drive }
setup-custom-none = Schaff in der App Datenträger mindestens { $size } freien Speicherplatz und such dann erneut. Luft kommt in den Platz, den du frei lässt.

## Connecting to the internet

setup-network-title = Mit dem Internet verbinden
setup-network-unavailable = Netzwerke sind gerade nicht verfügbar. Du kannst dich später über die Taskleiste verbinden.
setup-network-looking = Netzwerke werden gesucht
setup-network-cable = Über Kabel verbunden
setup-network-show-all = Alle Netzwerke anzeigen
setup-network-skip = Überspringen
setup-network-failed = Verbindung fehlgeschlagen
setup-network-wrong-password = Falsches Passwort
setup-network-connected = Verbunden
setup-network-connecting = Wird verbunden
setup-network-saved = Gespeichert
setup-network-password = Passwort
setup-network-join = Verbinden

## Account

setup-account-title = Wer nutzt diesen Computer?
setup-account-full-name = Dein Name
setup-account-full-name-example = Konrad Zuse
setup-account-user-name = Benutzername
setup-account-password = Passwort
setup-account-repeat = Erneut eingeben
setup-account-user-name-invalid = Verwende Kleinbuchstaben, Zahlen, - und _
setup-account-full-name-invalid = Lass Kommas und Doppelpunkte weg
setup-account-mismatch = Die Passwörter stimmen nicht überein

## Installing

setup-finishing-failed-title = Luft konnte nicht installiert werden
setup-finishing-failed-stick = Dein Computer startet noch genauso wie vorher. Du kannst Luft weiter vom USB-Stick verwenden oder neu starten und es erneut versuchen.
setup-finishing-failed-trying = Dein Computer startet noch genauso wie vorher. Du kannst Luft weiter so verwenden, wie es jetzt ist, oder neu starten und es erneut versuchen.
setup-finishing-use-stick = Luft vom Stick verwenden
setup-finishing-keep-trying = Luft weiter ausprobieren
setup-finishing-installed-title = Luft ist installiert
setup-finishing-restart = Starte neu, um Luft zu verwenden.
setup-finishing-description = Luft wird auf deinen Computer kopiert. Das dauert ein paar Minuten.
setup-finishing-plug-in = Lass deinen Computer am Strom, bis alles fertig ist.
setup-stage-idle = Wird vorbereitet
setup-stage-preparing = Platz für Luft wird geschaffen
setup-stage-copying = Luft wird kopiert
setup-stage-waiting = Wird abgeschlossen
setup-stage-configuring = Dein Konto wird eingerichtet
setup-stage-finished = Fertig

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Code wird abgerufen

## Encryption

setup-protect-keep-safe = Bewahre diesen Wiederherstellungsschlüssel an einem sicheren Ort auf, nicht bei diesem Computer. Du brauchst ihn, falls sich der Computer einmal nicht von selbst entsperren kann.

## Fingerprint

setup-fingerprint-title = Mit dem Finger anmelden
setup-fingerprint-description = Entsperre Luft mit einer Berührung, statt dein Passwort einzugeben. Weitere Finger kannst du später in den Einstellungen hinzufügen.
setup-fingerprint-which = Welcher Finger?
setup-fingerprint-another = Weiteren Finger hinzufügen?
setup-fingerprint-finger = Finger
setup-fingerprint-no-reader = Der Fingerabdrucksensor antwortet nicht. Du kannst später in den Einstellungen einen Fingerabdruck hinzufügen.
setup-fingerprint-add = Fingerabdruck hinzufügen
setup-fingerprint-choose-another = Anderen Finger wählen

## Done

setup-ready-title = Alles bereit
setup-ready-done = Dein Desktop ist bereit. Viel Spaß mit Luft.
setup-ready-start = Luft verwenden
