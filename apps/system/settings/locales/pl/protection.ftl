## Shared buttons

settings-protection-cancel = Anuluj
settings-protection-close = Zamknij
settings-protection-restart = Uruchom ponownie
settings-protection-remove = Usuń
settings-protection-turn-on = Włącz
settings-protection-set-up = Skonfiguruj

## Privacy: screen lock

settings-privacy-screen-lock = Blokada ekranu
settings-privacy-screen-off = Wyłączanie ekranu
settings-privacy-screen-off-never = Nigdy
settings-privacy-lock-when-off = Blokuj ekran, gdy się wyłącza
settings-privacy-lock-after = Blokuj po
settings-privacy-lock-after-hint = Jak długo czekać po wyłączeniu ekranu
settings-privacy-lock-immediately = Natychmiast

## Privacy: location, camera and microphone

settings-privacy-app-access = Dostęp aplikacji
settings-privacy-location-services = Usługi lokalizacji
settings-privacy-location-services-hint = Pozwala aplikacjom ustalić, gdzie jesteś, na potrzeby map, pogody i stref czasowych
settings-privacy-camera-allow = Zezwalaj aplikacjom na używanie kamery
settings-privacy-microphone-allow = Zezwalaj aplikacjom na używanie mikrofonu

## Privacy: file history

settings-privacy-file-history = Historia plików
settings-privacy-remember-files = Zapamiętuj ostatnio używane pliki
settings-privacy-keep-history = Przechowuj historię przez
settings-privacy-keep-forever = Bez ograniczeń
settings-privacy-clear-history = Wyczyść historię
settings-privacy-clear = Wyczyść
settings-privacy-clear-title = Wyczyścić historię plików?
settings-privacy-clear-description = Aplikacje nie będą już pokazywać ostatnio otwieranych plików. Same pliki pozostaną na swoim miejscu.

## Privacy: trash and temporary files

settings-privacy-cleanup = Kosz i pliki tymczasowe
settings-privacy-empty-trash = Opróżniaj kosz automatycznie
settings-privacy-delete-temp = Usuwaj pliki tymczasowe automatycznie
settings-privacy-delete-temp-hint = Twoje pliki w folderach tymczasowych, których ostatnio nic nie używało
settings-privacy-delete-after = Usuwaj po

## Security: summary at the top of the page

settings-security-protections = Zabezpieczenia
settings-security-protected = Urządzenie jest chronione
settings-security-could-be-safer = Urządzenie mogłoby być lepiej chronione
settings-security-not-encrypted-description = Jego dysk nie jest zaszyfrowany, więc każdy, kto go wyjmie, może odczytać pliki.
settings-security-firmware-ready-description = Aktualizacje oprogramowania układowego są gotowe na stronie Aktualizacje.
settings-security-encrypted-secure-boot = Dysk jest zaszyfrowany, a Secure Boot sprawdza sposób uruchamiania.
settings-security-encrypted = Dysk jest zaszyfrowany.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Tylko zaufane oprogramowanie może uruchomić ten komputer
settings-security-chip = Procesor zabezpieczeń
settings-security-chip-description = Chroni klucze i sprawdza, jak uruchomił się ten komputer
settings-firmware-updates-ready = Aktualizacje oprogramowania układowego są gotowe
settings-firmware-updates-count = { $count ->
    [one] { $count } aktualizacja sprzętu na stronie Aktualizacje
    [few] { $count } aktualizacje sprzętu na stronie Aktualizacje
    [many] { $count } aktualizacji sprzętu na stronie Aktualizacje
   *[other] { $count } aktualizacji sprzętu na stronie Aktualizacje
}

## Security: signed startup

settings-security-signed-startup = Podpisane uruchamianie
settings-security-signed-startup-on = Menu rozruchu i system są podpisane dla tego komputera
settings-security-signed-startup-purpose = Pozwala uruchamiać ten komputer tylko oprogramowaniu podpisanemu dla niego
settings-security-signed-startup-restart = Zacznie działać po ponownym uruchomieniu
settings-security-try-again = Spróbuj ponownie

## Security: games with anti-cheat

settings-security-anti-cheat = Gry z ochroną przed oszustwami
settings-security-anti-cheat-ready = Gotowe na gry z ochroną przed oszustwami
settings-security-anti-cheat-removing = Usuń pozostałe klucze na niebieskim ekranie po ponownym uruchomieniu
settings-security-anti-cheat-luft-key = Firma Epic musi jeszcze dodać klucz systemu Luft do swojej listy
settings-security-anti-cheat-ready-description = Gry mogą sprawdzić, jak uruchomił się ten komputer

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Usuń klucze po ponownym uruchomieniu
settings-security-key-steps-remove-description = Po ponownym uruchomieniu niebieski ekran zapyta o usunięcie kluczy. Czeka tylko 10 sekund, więc naciśnij dowolny klawisz, gdy tylko się pojawi.
settings-security-key-enter = Enter
settings-security-key-code = Kod { $code }
settings-security-key-steps-remove-missed = Jeśli nie zdążysz, komputer uruchomi się normalnie i możesz spróbować ponownie tutaj.
settings-security-later = Później
settings-security-restart-now = Uruchom ponownie teraz

## Security: hardware security level

settings-security-hardware = Bezpieczeństwo sprzętu
settings-security-hardware-level-0 = Sprzęt ma niewiele z możliwych zabezpieczeń
settings-security-hardware-level-1 = Sprzęt ma podstawowe zabezpieczenia
settings-security-hardware-level-2 = Sprzęt ma ważne zabezpieczenia
settings-security-hardware-level-3 = Sprzęt jest dobrze chroniony
settings-security-hardware-level-4 = Sprzęt chroni się sam podczas pracy
settings-security-hardware-level-5 = Sprzęt chroni się sam i potrafi to udowodnić
settings-security-hardware-description = { $summary }, poziom { $level } z { $highest }.
settings-security-hardware-next = Do następnego poziomu
settings-security-hardware-highest = To najwyższy możliwy poziom.
settings-security-hardware-inactive = Obecnie nieaktywne
settings-security-hardware-fix-maker = { $count ->
    [one] Tylko producent komputera może to dodać, zwykle w aktualizacji oprogramowania układowego:
    [few] Tylko producent komputera może je dodać, zwykle w aktualizacji oprogramowania układowego:
    [many] Tylko producent komputera może je dodać, zwykle w aktualizacji oprogramowania układowego:
   *[other] Tylko producent komputera może je dodać, zwykle w aktualizacji oprogramowania układowego:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] To można włączyć w ustawieniach oprogramowania układowego komputera:
    [few] Te można włączyć w ustawieniach oprogramowania układowego komputera:
    [many] Te można włączyć w ustawieniach oprogramowania układowego komputera:
   *[other] Te można włączyć w ustawieniach oprogramowania układowego komputera:
}
settings-security-hardware-fix-system = { $count ->
    [one] To zależy od konfiguracji systemu:
    [few] Te zależą od konfiguracji systemu:
    [many] Te zależą od konfiguracji systemu:
   *[other] Te zależą od konfiguracji systemu:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] To nie jest dostępne na tym komputerze:
    [few] Te nie są dostępne na tym komputerze:
    [many] Te nie są dostępne na tym komputerze:
   *[other] Te nie są dostępne na tym komputerze:
}

## Device encryption

settings-encryption = Szyfrowanie urządzenia
settings-encryption-not-encrypted = Wyłączone
settings-encryption-starts-differently = Ten komputer uruchamia się teraz inaczej

## Device encryption: other drives

settings-encryption-drives = Inne dyski
settings-encryption-drives-hint = Szyfruj inne dyski i pamięci USB w aplikacji Dyski
settings-encryption-drive-encrypting = Szyfrowanie dysku, ukończono { $percent }
settings-encryption-drive-encrypting-paused = Szyfrowanie dysku wstrzymane przy { $percent }
settings-encryption-drive-decrypting = Odszyfrowywanie dysku, ukończono { $percent }
settings-encryption-drive-decrypting-paused = Odszyfrowywanie dysku wstrzymane przy { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } zaszyfrowany dysk odblokowuje się razem z tym komputerem
    [few] { $count } zaszyfrowane dyski odblokowują się razem z tym komputerem
    [many] { $count } zaszyfrowanych dysków odblokowuje się razem z tym komputerem
   *[other] { $count } zaszyfrowanego dysku odblokowuje się razem z tym komputerem
}

## Passwords and keys (the keyring)

settings-passwords-title = Hasła i klucze
settings-passwords-not-running = Pęk kluczy nie działa
settings-passwords-locked = Zablokowany
settings-passwords-contents = { $count ->
    [0] Nic jeszcze nie zapisano
    [one] { $count } hasło lub klucz
    [few] { $count } hasła i klucze
    [many] { $count } haseł i kluczy
   *[other] { $count } hasła lub klucza
}
settings-passwords-protected-chip = Chroniony hasłem i procesorem zabezpieczeń
settings-passwords-protected = Chroniony hasłem
settings-passwords-unlock = Odblokuj
settings-passwords-lock = Zablokuj
settings-passwords-seal-title = Zapieczętuj procesorem zabezpieczeń
settings-passwords-seal-description = Ich kopii nie da się otworzyć na innym komputerze
settings-passwords-seal = Zapieczętuj
settings-passwords-fingerprint-on = Odblokowywany odciskiem palca
settings-passwords-fingerprint-on-description = Logowanie odciskiem palca odblokowuje też hasła
settings-passwords-fingerprint = Odblokowuj odciskiem palca
settings-passwords-fingerprint-description = Najpierw dodaj odcisk palca na stronie Użytkownicy
settings-passwords-pin = Pytaj o kod PIN po odcisku palca
settings-passwords-pin-locked = Odblokuj pęk kluczy, aby to zmienić
settings-passwords-pin-description = Aby sam odcisk palca nie wystarczył do ich odblokowania
settings-passwords-lock-with-screen = Blokuj razem z ekranem
settings-passwords-apps = Dane logowania i aktywność aplikacji
settings-passwords-apps-locked = Odblokuj pęk kluczy, aby je zobaczyć
settings-passwords-apps-description = Co aplikacje tu przechowują i kiedy z tego korzystały
settings-passwords-apps-allowed = Które aplikacje mogą używać twoich haseł
settings-passwords-apps-allowed-hint = Ustawiane na stronie Aplikacje

## Passwords and keys: apps with access

settings-passwords-stores = Dane logowania aplikacji
settings-passwords-stores-count = { $count ->
    [one] Zapisane dane logowania: { $count }
    [few] Zapisane dane logowania: { $count }
    [many] Zapisane dane logowania: { $count }
   *[other] Zapisane dane logowania: { $count }
}
settings-passwords-forget = Zapomnij
settings-passwords-forget-title = Zapomnieć dane zapisane przez aplikację { $app }?
settings-passwords-forget-description = Aplikacja { $app } utraci przechowywane tu dane logowania, więc może być konieczne ponowne zalogowanie się w niej.

## Passwords and keys: recent access

settings-passwords-history = Ostatni dostęp
settings-passwords-history-read = Aplikacja { $app } użyła „{ $item }”
settings-passwords-history-read-unnamed = Aplikacja { $app } użyła zapisanego hasła
settings-passwords-history-saved = Aplikacja { $app } zapisała „{ $item }”
settings-passwords-history-saved-unnamed = Aplikacja { $app } zapisała hasło
settings-passwords-history-deleted = Aplikacja { $app } usunęła „{ $item }”
settings-passwords-history-deleted-unnamed = Aplikacja { $app } usunęła zapisane hasło
settings-passwords-history-denied = Aplikacja { $app } nie uzyskała zgody na użycie „{ $item }”
settings-passwords-history-denied-unnamed = Aplikacja { $app } nie uzyskała zgody na użycie zapisanego hasła
settings-passwords-history-signed = Aplikacja { $app } podpisała za pomocą „{ $item }”
settings-passwords-history-signed-unnamed = Aplikacja { $app } podpisała za pomocą zapisanego hasła
settings-passwords-history-clear = Wyczyść historię
settings-passwords-history-clear-button = Wyczyść
settings-passwords-history-clear-title = Wyczyścić historię dostępu?
settings-passwords-history-clear-confirm = Lista aplikacji, które używały pęku kluczy, wraz z datami zostanie usunięta. Zapisane hasła i klucze pozostaną bez zmian.

## Passwords and keys: SSH keys

settings-passwords-ssh = Klucze SSH
settings-passwords-ssh-unnamed = Klucz bez nazwy
settings-passwords-ssh-in-chip = Przechowywany w procesorze zabezpieczeń
settings-passwords-ssh-added = Dodano { $when }
settings-passwords-ssh-confirm = Pytaj przed każdym użyciem
settings-passwords-ssh-confirm-label = Pytaj przed każdym użyciem klucza { $name }
settings-passwords-ssh-add-row = Dodaj klucz
settings-passwords-ssh-remove-title = Usunąć „{ $name }”?
settings-passwords-ssh-remove-chip = Ten klucz istnieje tylko w procesorze zabezpieczeń tego komputera, więc zniknie na zawsze. Serwery, które akceptują tylko ten klucz, nie pozwolą ci się już za jego pomocą zalogować.
settings-passwords-ssh-remove-description = Serwery, które akceptują tylko ten klucz, nie pozwolą ci się już za jego pomocą zalogować. Tej operacji nie można cofnąć.
settings-passwords-ssh-add-title = Dodaj klucz SSH
settings-passwords-ssh-add-description = Nowy klucz zostanie utworzony na tym komputerze. Skopiuj jego klucz publiczny na serwery, na których chcesz się logować.
settings-passwords-ssh-name = Nazwa
settings-passwords-ssh-name-placeholder = Na przykład laptop służbowy
settings-passwords-ssh-chip = Przechowuj w procesorze zabezpieczeń
settings-passwords-ssh-chip-description = Nigdy nie da się go skopiować z tego komputera, nawet tobie
settings-passwords-ssh-chip-unsupported = Procesor zabezpieczeń tego komputera nie obsługuje kluczy SSH
settings-passwords-ssh-add = Dodaj klucz
