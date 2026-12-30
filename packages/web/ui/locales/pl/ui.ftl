## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimalizuj
ui-window-maximize = Maksymalizuj
ui-window-close = Zamknij

## Text editing context menu

ui-edit-cut = Wytnij
ui-edit-copy = Kopiuj
ui-edit-paste = Wklej
ui-edit-select-all = Zaznacz wszystko

## Form controls

ui-select-placeholder = Wybierz
ui-password-show = Pokaż hasło
ui-password-hide = Ukryj hasło
ui-toast-dismiss = Odrzuć

## Media playback controls

ui-media-play = Odtwórz
ui-media-pause = Wstrzymaj
ui-media-mute = Wycisz
ui-media-unmute = Wyłącz wyciszenie
ui-media-volume = Głośność
ui-media-position = Pozycja odtwarzania

## Pictures in documents

ui-remote-images-hidden = Obrazy z internetu są ukryte
ui-remote-images-show = Pokaż

## Splitting a drive between Windows and Luft

ui-split-space = Miejsce na Luft
ui-split-windows-size = { $size }, zajęte: { $used }

## Recovery key

ui-recovery-key-label = Klucz odzyskiwania { $key }
ui-recovery-key-save = Zapisz do pliku
ui-recovery-key-print = Drukuj
ui-recovery-key-copy = Kopiuj
ui-recovery-key-saved = Zapisano
ui-recovery-key-printing = Wysłano do drukarki
ui-recovery-key-copied = Skopiowano

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Prawy palec wskazujący
    .inline = prawy palec wskazujący
ui-finger-left-index = Lewy palec wskazujący
    .inline = lewy palec wskazujący
ui-finger-right-thumb = Prawy kciuk
    .inline = prawy kciuk
ui-finger-left-thumb = Lewy kciuk
    .inline = lewy kciuk
ui-finger-right-middle = Prawy palec środkowy
    .inline = prawy palec środkowy
ui-finger-left-middle = Lewy palec środkowy
    .inline = lewy palec środkowy
ui-finger-right-ring = Prawy palec serdeczny
    .inline = prawy palec serdeczny
ui-finger-left-ring = Lewy palec serdeczny
    .inline = lewy palec serdeczny
ui-finger-right-little = Prawy mały palec
    .inline = prawy mały palec
ui-finger-left-little = Lewy mały palec
    .inline = lewy mały palec

ui-fingerprint-place = Przyłóż { $finger } do czytnika.
ui-fingerprint-swipe = Przesuń { $finger } po czytniku.
ui-fingerprint-stage-passed = Dobrze. Unieś palec i przyłóż go ponownie.
ui-fingerprint-stage-passed-swipe = Dobrze. Przesuń jeszcze raz.
ui-fingerprint-retry = Nie udało się dobrze odczytać. Spróbuj ponownie.
ui-fingerprint-swipe-too-short = Przesuń palec trochę wolniej.
ui-fingerprint-not-centered = Przyłóż palec na środku czytnika.
ui-fingerprint-remove-and-retry = Unieś palec i spróbuj ponownie.
ui-fingerprint-added = Dodano odcisk palca.
ui-fingerprint-full = W czytniku nie ma już miejsca na kolejny odcisk palca.
ui-fingerprint-disconnected = Czytnik linii papilarnych przestał odpowiadać. Spróbuj ponownie za chwilę.
ui-fingerprint-duplicate = Ten palec jest już zapisany w czytniku, prawdopodobnie przez system Windows lub inne konto. Użyj innego palca.
ui-fingerprint-failed = Nie udało się dodać tego odcisku palca. Spróbuj ponownie.

## Sizes and times

ui-time-just-now = przed chwilą
ui-time-yesterday = Wczoraj, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Anuluj
ui-dialog-close = Zamknij
ui-dialog-back = Wstecz
ui-dialog-continue = Dalej
ui-dialog-done = Gotowe

## Passphrases

ui-passphrase-field = Fraza hasła
ui-passphrase-confirm = Potwierdź
ui-passphrase-type-again = Wpisz ponownie
ui-passphrase-length = { $min ->
    [one] Co najmniej { $min } znak
    [few] Co najmniej { $min } znaki
    [many] Co najmniej { $min } znaków
   *[other] Co najmniej { $min } znaku
}
ui-passphrase-mismatch = Frazy hasła nie są zgodne

## Encryption

ui-encryption-checking = Sprawdzanie

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Użyj co najmniej { $count } znaku
    [few] Użyj co najmniej { $count } znaków
    [many] Użyj co najmniej { $count } znaków
   *[other] Użyj co najmniej { $count } znaku
}
ui-password-strength-weak = Słabe. Dłuższe hasła złożone z kilku słów trudniej odgadnąć.
ui-password-strength-fair = Średnie. Kilka dodatkowych znaków je wzmocni.
ui-password-strength-strong = Silne

## Color picker

ui-color-lightness = Jasność
