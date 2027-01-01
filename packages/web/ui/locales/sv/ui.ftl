## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimera
ui-window-maximize = Maximera
ui-window-restore = Återställ
ui-window-close = Stäng
ui-window-sidebar = Visa sidofältet
ui-edit-undo = Ångra
ui-edit-redo = Gör om

## Text editing context menu

ui-edit-cut = Klipp ut
ui-edit-copy = Kopiera
ui-edit-copy-link = Kopiera länk
ui-edit-paste = Klistra in
ui-edit-select-all = Markera all text
ui-edit-add-to-dictionary = Lägg till i ordlistan
ui-key-ctrl = Ctrl
ui-key-shift = Skift
ui-row-managed = Hanteras av din organisation

## Form controls

ui-select-placeholder = Välj
ui-password-show = Visa lösenord
ui-password-hide = Dölj lösenord
ui-search-clear = Rensa sökning
ui-picker-search = Sök
ui-picker-empty = Inga träffar
ui-toast-dismiss = Stäng
ui-toast-details = Detaljer
ui-stepper-less = Mindre
ui-stepper-more = Mer
ui-retry = Försök igen
ui-details = Detaljer
ui-strip-previous = Föregående
ui-strip-next = Nästa

## Media playback controls

ui-media-play = Spela upp
ui-media-pause = Pausa
ui-media-mute = Stäng av ljudet
ui-media-unmute = Slå på ljudet
ui-media-volume = Volym
ui-media-position = Position

## Pictures in documents

ui-remote-images-hidden = Bilder från webben är dolda
ui-remote-images-show = Visa

## Splitting a drive between Windows and Luft

ui-split-space = Utrymme för Luft
ui-split-windows-size = { $size }, varav { $used } används

## Recovery key

ui-recovery-key-label = Återställningsnyckel { $key }
ui-recovery-key-save = Spara i en fil…
ui-recovery-key-print = Skriv ut…
ui-recovery-key-copy = Kopiera
ui-recovery-key-saved = Sparad
ui-recovery-key-printing = Skickad till skrivaren
ui-recovery-key-copied = Kopierad
ui-recovery-key-checked = Nedskriven
ui-recovery-key-save-failed = Nyckeln kunde inte sparas
ui-recovery-key-print-failed = Nyckeln kunde inte skrivas ut
ui-recovery-key-copy-failed = Nyckeln kunde inte kopieras
ui-recovery-key-write = Skriv ned den…
ui-recovery-key-write-title = Skriv ned återställningsnyckeln
ui-recovery-key-write-description = Skriv ned de 12 orden i rätt ordning och förvara papperet säkert, åtskilt från datorn.
ui-recovery-key-written = Jag har skrivit ned dem
ui-recovery-key-check-title = Kontrollera det du skrev
ui-recovery-key-check = Skriv orden { $first }, { $second } och { $third } från papperet. Det räcker med fyra bokstäver av varje ord.
ui-recovery-key-word = Ord { $number }
ui-recovery-key-word-wrong = Det är inte ord { $number }

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Höger pekfinger
    .inline = ditt högra pekfinger
ui-finger-left-index = Vänster pekfinger
    .inline = ditt vänstra pekfinger
ui-finger-right-thumb = Höger tumme
    .inline = din högra tumme
ui-finger-left-thumb = Vänster tumme
    .inline = din vänstra tumme
ui-finger-right-middle = Höger långfinger
    .inline = ditt högra långfinger
ui-finger-left-middle = Vänster långfinger
    .inline = ditt vänstra långfinger
ui-finger-right-ring = Höger ringfinger
    .inline = ditt högra ringfinger
ui-finger-left-ring = Vänster ringfinger
    .inline = ditt vänstra ringfinger
ui-finger-right-little = Höger lillfinger
    .inline = ditt högra lillfinger
ui-finger-left-little = Vänster lillfinger
    .inline = ditt vänstra lillfinger

ui-fingerprint-place = Lägg { $finger } på sensorn.
ui-fingerprint-swipe = Dra { $finger } över sensorn.
ui-fingerprint-stage-passed = Bra. Lyft fingret och lägg det på igen.
ui-fingerprint-stage-passed-swipe = Bra. Dra igen.
ui-fingerprint-retry = Det gick inte att läsa av. Försök igen.
ui-fingerprint-swipe-too-short = Dra lite långsammare.
ui-fingerprint-not-centered = Lägg fingret mitt på sensorn.
ui-fingerprint-remove-and-retry = Lyft fingret och försök igen.
ui-fingerprint-added = Fingeravtrycket har lagts till.
ui-fingerprint-full = Läsaren har inte plats för fler fingeravtryck.
ui-fingerprint-disconnected = Fingeravtrycksläsaren slutade svara. Försök igen om en stund.
ui-fingerprint-duplicate = Läsaren har redan det här fingret sparat, förmodligen från Windows eller ett annat konto. Använd ett annat finger.
ui-fingerprint-failed = Det gick inte att lägga till fingeravtrycket. Försök igen.

## Sizes and times

ui-time-just-now = nyss
ui-time-yesterday = I går kl. { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Avbryt
ui-dialog-close = Stäng
ui-dialog-back = Tillbaka
ui-dialog-continue = Fortsätt
ui-dialog-done = Klar

## Passphrases

ui-passphrase-field = Lösenfras
ui-passphrase-confirm = Bekräfta
ui-passphrase-type-again = Skriv den igen
ui-passphrase-length = { $min ->
    [one] Minst { $min } tecken
   *[other] Minst { $min } tecken
}
ui-passphrase-mismatch = Lösenfraserna matchar inte

## Encryption

ui-encryption-checking = Kontrollerar
ui-security-key-add-title = Lägg till en säkerhetsnyckel
ui-security-key-plug-in = Anslut säkerhetsnyckeln.
ui-security-key-enter-pin = Ange säkerhetsnyckelns PIN-kod.
ui-security-key-choose-pin = Nyckeln saknar PIN-kod. Välj en med minst 4 tecken.
ui-security-key-ready = Nyckeln kontrollerar ditt fingeravtryck själv.
ui-security-key-waiting = Förbereder nyckeln
ui-security-key-touch = Rör vid säkerhetsnyckeln.
ui-security-key-touch-again = Rör vid den en gång till.
ui-security-key-added = Säkerhetsnyckeln kan nu användas för att logga in och låsa upp.
ui-security-key-pin-confirm = Bekräfta PIN-koden
ui-security-key-pin-mismatch = PIN-koderna stämmer inte överens
ui-sign-in-add = Lägg till
ui-sign-in-pin = PIN-kod
ui-sign-in-not-authorized = Du måste först bekräfta din identitet
ui-sign-in-no-key = Anslut en säkerhetsnyckel som stöder FIDO2
ui-sign-in-no-card = Sätt in ett smartkort med ett certifikat
ui-sign-in-wrong-pin = PIN-koden fungerade inte
ui-sign-in-blocked = PIN-koden har spärrats efter för många felaktiga försök
ui-sign-in-pin-too-simple = PIN-koden är för enkel för nyckeln
ui-sign-in-timed-out = Du hann inte röra vid nyckeln i tid
ui-sign-in-already-added = Den här har redan lagts till
ui-sign-in-key-not-allowed = Din organisation godkänner inte den här nyckelmodellen
ui-sign-in-key-unverified = Din organisation kunde inte bekräfta vem som tillverkat nyckeln
ui-sign-in-key-compromised = Den här nyckelmodellen har en känd säkerhetsbrist
ui-sign-in-managed = Din organisation tillåter inte detta
ui-sign-in-failed = Det fungerade inte. Försök igen.

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Använd minst { $count } tecken
   *[other] Använd minst { $count } tecken
}
ui-password-strength-weak = Svagt. Längre lösenord med en blandning av ord är svårare att gissa.
ui-password-strength-fair = Godtagbart. Några tecken till gör det starkare.
ui-password-strength-strong = Starkt
ui-color-hue = Nyans

## Color picker

ui-color-lightness = Ljushet
