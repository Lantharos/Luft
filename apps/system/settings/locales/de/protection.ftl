## Shared buttons

settings-protection-cancel = Abbrechen
settings-protection-close = Schließen
settings-protection-restart = Neu starten
settings-protection-remove = Entfernen
settings-protection-turn-on = Einschalten
settings-protection-set-up = Einrichten

## Privacy: screen lock

settings-privacy-screen-lock = Bildschirmsperre
settings-privacy-screen-off = Bildschirm schaltet sich aus
settings-privacy-screen-off-never = Nie
settings-privacy-lock-when-off = Bildschirm sperren, wenn er sich ausschaltet
settings-privacy-lock-after = Sperren nach
settings-privacy-lock-after-hint = Wie lange gewartet wird, nachdem der Bildschirm aus ist
settings-privacy-lock-immediately = Sofort

## Privacy: location, camera and microphone

settings-privacy-app-access = App-Zugriff
settings-privacy-location-services = Ortungsdienste
settings-privacy-location-services-hint = Lässt Apps herausfinden, wo du bist – für Karten, Wetter und Zeitzonen
settings-privacy-camera-allow = Apps die Kamera verwenden lassen
settings-privacy-microphone-allow = Apps das Mikrofon verwenden lassen

## Privacy: file history

settings-privacy-file-history = Dateiverlauf
settings-privacy-remember-files = Zuletzt verwendete Dateien merken
settings-privacy-keep-history = Verlauf behalten für
settings-privacy-keep-forever = Unbegrenzt
settings-privacy-clear-history = Verlauf löschen
settings-privacy-clear = Löschen
settings-privacy-clear-title = Dateiverlauf löschen?
settings-privacy-clear-description = Apps zeigen die zuletzt geöffneten Dateien nicht mehr an. Die Dateien selbst bleiben, wo sie sind.

## Privacy: trash and temporary files

settings-privacy-cleanup = Papierkorb und temporäre Dateien
settings-privacy-empty-trash = Papierkorb automatisch leeren
settings-privacy-delete-temp = Temporäre Dateien automatisch löschen
settings-privacy-delete-temp-hint = Deine Dateien in temporären Ordnern, die zuletzt nichts verwendet hat
settings-privacy-delete-after = Löschen nach

## Security: summary at the top of the page

settings-security-protections = Schutzfunktionen
settings-security-protected = Dein Gerät ist geschützt
settings-security-could-be-safer = Dein Gerät könnte sicherer sein
settings-security-not-encrypted-description = Sein Datenträger ist nicht verschlüsselt, daher kann jeder, der ihn ausbaut, deine Dateien lesen.
settings-security-firmware-ready-description = Firmware-Updates für deine Hardware liegen unter „Updates“ bereit.
settings-security-encrypted-secure-boot = Dein Datenträger ist verschlüsselt und Secure Boot prüft, wie er startet.
settings-security-encrypted = Dein Datenträger ist verschlüsselt.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Nur vertrauenswürdige Software kann diesen Computer starten
settings-security-chip = Sicherheitschip
settings-security-chip-description = Schützt Schlüssel und prüft, wie dieser Computer gestartet ist
settings-firmware-updates-ready = Firmware-Updates sind bereit
settings-firmware-updates-count = { $count ->
    [one] { $count } Update für deine Hardware unter „Updates“
   *[other] { $count } Updates für deine Hardware unter „Updates“
}

## Security: signed startup

settings-security-signed-startup = Signierter Start
settings-security-signed-startup-on = Bootmenü und System sind für diesen Computer signiert
settings-security-signed-startup-purpose = Lässt nur Software starten, die für diesen Computer signiert ist
settings-security-signed-startup-restart = Wird nach einem Neustart verwendet
settings-security-try-again = Erneut versuchen

## Security: games with anti-cheat

settings-security-anti-cheat = Spiele mit Anti-Cheat
settings-security-anti-cheat-ready = Bereit für Spiele mit Anti-Cheat
settings-security-anti-cheat-removing = Entferne beim Neustart die anderen Schlüssel auf dem blauen Bildschirm
settings-security-anti-cheat-luft-key = Epic muss den Schlüssel von Luft noch in seine Liste aufnehmen
settings-security-anti-cheat-ready-description = Spiele können prüfen, wie dieser Computer gestartet ist

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Schlüssel beim Neustart entfernen
settings-security-key-steps-remove-description = Nach dem Neustart fragt ein blauer Bildschirm, ob Schlüssel entfernt werden sollen. Er wartet nur 10 Sekunden, also drück eine beliebige Taste, sobald er erscheint.
settings-security-key-enter = Eingabe
settings-security-key-code = Code { $code }
settings-security-key-steps-remove-missed = Wenn du ihn verpasst, startet dein Computer wie gewohnt und du kannst es hier erneut versuchen.
settings-security-later = Später
settings-security-restart-now = Jetzt neu starten

## Security: hardware security level

settings-security-hardware = Hardwaresicherheit
settings-security-hardware-level-0 = Deiner Hardware fehlen viele mögliche Schutzfunktionen
settings-security-hardware-level-1 = Deine Hardware hat die grundlegenden Schutzfunktionen
settings-security-hardware-level-2 = Deine Hardware hat die wichtigen Schutzfunktionen
settings-security-hardware-level-3 = Deine Hardware ist gut geschützt
settings-security-hardware-level-4 = Deine Hardware schützt sich im laufenden Betrieb selbst
settings-security-hardware-level-5 = Deine Hardware schützt sich selbst und kann es nachweisen
settings-security-hardware-description = { $summary }, Stufe { $level } von { $highest }.
settings-security-hardware-next = Für die nächste Stufe
settings-security-hardware-highest = Das ist die höchste Stufe, die es gibt.
settings-security-hardware-inactive = Gerade nicht aktiv
settings-security-hardware-fix-maker = { $count ->
    [one] Nur der Hersteller deines Computers kann das nachrüsten, meist mit einem Firmware-Update:
   *[other] Nur der Hersteller deines Computers kann diese nachrüsten, meist mit einem Firmware-Update:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Das lässt sich in den Firmware-Einstellungen deines Computers einschalten:
   *[other] Diese lassen sich in den Firmware-Einstellungen deines Computers einschalten:
}
settings-security-hardware-fix-system = { $count ->
    [one] Das hängt davon ab, wie das System eingerichtet ist:
   *[other] Diese hängen davon ab, wie das System eingerichtet ist:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Das ist auf diesem Computer nicht verfügbar:
   *[other] Diese sind auf diesem Computer nicht verfügbar:
}

## Device encryption

settings-encryption = Geräteverschlüsselung
settings-encryption-not-encrypted = Aus
settings-encryption-starts-differently = Dieser Computer startet jetzt anders

## Device encryption: other drives

settings-encryption-drives = Andere Laufwerke
settings-encryption-drives-hint = Andere Laufwerke und USB-Sticks in Datenträger verschlüsseln
settings-encryption-drive-encrypting = Ein Laufwerk wird verschlüsselt, { $percent } erledigt
settings-encryption-drive-encrypting-paused = Ein Laufwerk wird verschlüsselt, bei { $percent } angehalten
settings-encryption-drive-decrypting = Ein Laufwerk wird entschlüsselt, { $percent } erledigt
settings-encryption-drive-decrypting-paused = Ein Laufwerk wird entschlüsselt, bei { $percent } angehalten
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } verschlüsseltes Laufwerk entsperrt sich mit diesem Computer
   *[other] { $count } verschlüsselte Laufwerke entsperren sich mit diesem Computer
}

## Passwords and keys (the keyring)

settings-passwords-title = Passwörter und Schlüssel
settings-passwords-not-running = Dein Schlüsselbund läuft nicht
settings-passwords-locked = Gesperrt
settings-passwords-contents = { $count ->
    [0] Noch nichts gespeichert
    [one] { $count } Passwort oder Schlüssel
   *[other] { $count } Passwörter und Schlüssel
}
settings-passwords-protected-chip = Geschützt durch dein Passwort und den Sicherheitschip
settings-passwords-protected = Geschützt durch dein Passwort
settings-passwords-unlock = Entsperren
settings-passwords-lock = Sperren
settings-passwords-seal-title = Mit dem Sicherheitschip versiegeln
settings-passwords-seal-description = Kopien davon lassen sich auf keinem anderen Computer öffnen
settings-passwords-seal = Versiegeln
settings-passwords-fingerprint-on = Entsperrt mit deinem Fingerabdruck
settings-passwords-fingerprint-on-description = Wenn du dich damit anmeldest, werden auch deine Passwörter entsperrt
settings-passwords-fingerprint = Mit Fingerabdruck entsperren
settings-passwords-fingerprint-description = Füg zuerst unter „Benutzer“ einen Fingerabdruck hinzu
settings-passwords-pin = Nach dem Fingerabdruck nach einer PIN fragen
settings-passwords-pin-locked = Entsperr deinen Schlüsselbund, um das zu ändern
settings-passwords-pin-description = Damit ein Fingerabdruck allein sie nicht entsperren kann
settings-passwords-lock-with-screen = Mit dem Bildschirm sperren
settings-passwords-apps = App-Anmeldedaten und Aktivität
settings-passwords-apps-locked = Entsperr deinen Schlüsselbund, um sie zu sehen
settings-passwords-apps-description = Was Apps hier aufbewahren und wann sie es verwendet haben
settings-passwords-apps-allowed = Welche Apps deine Passwörter verwenden dürfen
settings-passwords-apps-allowed-hint = Unter „Apps“ einstellen

## Passwords and keys: apps with access

settings-passwords-stores = Anmeldedaten von Apps
settings-passwords-stores-count = { $count ->
    [one] { $count } gespeicherte Anmeldung
   *[other] { $count } gespeicherte Anmeldungen
}
settings-passwords-forget = Entfernen
settings-passwords-forget-title = Gespeichertes von { $app } entfernen?
settings-passwords-forget-description = { $app } verliert die Anmeldedaten, die hier abgelegt waren, daher musst du dich dort eventuell erneut anmelden.

## Passwords and keys: recent access

settings-passwords-history = Letzte Zugriffe
settings-passwords-history-read = { $app } hat „{ $item }“ verwendet
settings-passwords-history-read-unnamed = { $app } hat ein gespeichertes Passwort verwendet
settings-passwords-history-saved = { $app } hat „{ $item }“ gespeichert
settings-passwords-history-saved-unnamed = { $app } hat ein Passwort gespeichert
settings-passwords-history-deleted = { $app } hat „{ $item }“ gelöscht
settings-passwords-history-deleted-unnamed = { $app } hat ein gespeichertes Passwort gelöscht
settings-passwords-history-denied = { $app } durfte „{ $item }“ nicht verwenden
settings-passwords-history-denied-unnamed = { $app } durfte ein gespeichertes Passwort nicht verwenden
settings-passwords-history-signed = { $app } hat mit „{ $item }“ signiert
settings-passwords-history-signed-unnamed = { $app } hat mit einem gespeicherten Passwort signiert
settings-passwords-history-clear = Verlauf löschen
settings-passwords-history-clear-button = Löschen
settings-passwords-history-clear-title = Letzte Zugriffe löschen?
settings-passwords-history-clear-confirm = Die Liste, welche Apps deinen Schlüsselbund wann verwendet haben, wird gelöscht. Deine gespeicherten Passwörter und Schlüssel bleiben, wie sie sind.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-Schlüssel
settings-passwords-ssh-unnamed = Unbenannter Schlüssel
settings-passwords-ssh-in-chip = Im Sicherheitschip aufbewahrt
settings-passwords-ssh-added = Hinzugefügt { $when }
settings-passwords-ssh-confirm = Vor jeder Verwendung fragen
settings-passwords-ssh-confirm-label = Vor jeder Verwendung von { $name } fragen
settings-passwords-ssh-add-row = Schlüssel hinzufügen
settings-passwords-ssh-remove-title = „{ $name }“ entfernen?
settings-passwords-ssh-remove-chip = Er existiert nur im Sicherheitschip dieses Computers und ist damit endgültig weg. Server, die nur diesen Schlüssel akzeptieren, lassen dich damit nicht mehr hinein.
settings-passwords-ssh-remove-description = Server, die nur diesen Schlüssel akzeptieren, lassen dich damit nicht mehr hinein. Das kann nicht rückgängig gemacht werden.
settings-passwords-ssh-add-title = SSH-Schlüssel hinzufügen
settings-passwords-ssh-add-description = Auf diesem Computer wird ein neuer Schlüssel erstellt. Kopier seinen öffentlichen Schlüssel auf die Server, an denen du dich anmelden möchtest.
settings-passwords-ssh-name = Name
settings-passwords-ssh-name-placeholder = Zum Beispiel Arbeitslaptop
settings-passwords-ssh-chip = Im Sicherheitschip aufbewahren
settings-passwords-ssh-chip-description = Er kann nie von diesem Computer kopiert werden, nicht einmal von dir
settings-passwords-ssh-chip-unsupported = Der Sicherheitschip dieses Computers kann keine SSH-Schlüssel aufnehmen
settings-passwords-ssh-add = Schlüssel hinzufügen
