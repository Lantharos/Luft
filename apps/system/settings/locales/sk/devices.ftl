## Displays

settings-display-mirror = Zrkadliť obrazovky
settings-display-mirrored = Zrkadlené obrazovky
settings-display-reset = Obnoviť
settings-display-apply = Použiť
settings-display-arrangement-main = { $name }, hlavná obrazovka
settings-display-use = Používať túto obrazovku
settings-display-main = Hlavná obrazovka
settings-display-resolution-title = Rozlíšenie
settings-display-resolution = { $width } × { $height }
settings-display-refresh-rate-title = Obnovovacia frekvencia
settings-display-refresh-rate = { NUMBER($rate, maximumFractionDigits: 2) } Hz
settings-display-touch-taskbar = Dotykový panel úloh
settings-display-variable-refresh = Premenlivá obnovovacia frekvencia
settings-display-variable-refresh-description = Obrazovka sa prispôsobí snímkovej frekvencii hier na celej obrazovke, takže pohyb je plynulejší
settings-display-variable-refresh-off = Vypnutá
settings-display-variable-refresh-games = V hrách
settings-display-variable-refresh-fullscreen = Vo všetkých aplikáciách na celej obrazovke
settings-display-scale = Mierka
settings-display-orientation = Orientácia
settings-display-orientation-landscape = Na šírku
settings-display-orientation-portrait-right = Na výšku, otočené doprava
settings-display-orientation-portrait-left = Na výšku, otočené doľava
settings-display-orientation-landscape-flipped = Na šírku, prevrátené

## Display brightness

settings-display-brightness = Jas
settings-display-brightness-label = Jas obrazovky { $name }
settings-display-brightness-unsupported = Ak ho chcete meniť tu, zapnite DDC/CI v ponuke obrazovky
settings-display-brightness-unresponsive = Momentálne neodpovedá, o chvíľu sa to skúsi znova
settings-display-brightness-external = Externé obrazovky
settings-display-brightness-missing-tool = Ak chcete meniť ich jas tu, nainštalujte ddcutil
settings-display-brightness-needs-restart = Reštartujte, aby sa dokončilo nastavenie ich jasu
settings-display-brightness-no-access = Ak chcete meniť ich jas tu, odhláste sa a znova sa prihláste

## Night light

settings-display-night-light = Nočné osvetlenie
settings-display-night-light-description = Teplejšie farby večer, ktoré šetria oči
settings-display-night-light-schedule = Plán
settings-display-night-light-automatic = Od západu do východu slnka
settings-display-night-light-custom = Vlastný
settings-display-night-light-from = Zapnutie
settings-display-night-light-to = Vypnutie
settings-display-night-light-warmth = Teplota farieb

## Sound

settings-sound-volume = Hlasitosť
settings-sound-mute = Stlmiť: { $name }
settings-sound-unmute = Zrušiť stlmenie: { $name }
settings-sound-balance = Vyváženie
settings-sound-balance-center = Stred
settings-sound-balance-left = { $share } vľavo
settings-sound-balance-right = { $share } vpravo
settings-sound-louder = Povoliť hlasitosť nad 100 %
settings-sound-louder-description = Pri vyššej hlasitosti môže byť zvuk skreslený
settings-sound-input-level = Úroveň vstupu
settings-sound-apps = Hlasitosť aplikácií
settings-sound-app-output = Výstup zvuku aplikácie { $app }
settings-sound-profiles = Profily zariadení

## System sounds

settings-sound-system = Systémové zvuky
settings-sound-kind-notifications = Oznámenia
    .description = Stíšené pri zapnutom Nerušiť, v hrách a pri zdieľaní obrazovky
    .preview = Prehrať zvuk oznámenia
settings-sound-kind-devices = Zariadenia a nabíjanie
    .description = Pripojenie zariadenia alebo nabíjačky a slabá batéria
    .preview = Prehrať zvuk zariadenia
settings-sound-kind-volume = Odozva hlasitosti
    .description = Cvaknutie pri zmene hlasitosti
    .preview = Prehrať cvaknutie hlasitosti
settings-sound-kind-screenshots = Snímky obrazovky
    .description = Zvuk spúšte pri uložení snímky obrazovky
    .preview = Prehrať zvuk spúšte
settings-sound-kind-recording = Nahrávanie
    .description = Keď sa spustí alebo zastaví záznam obrazovky, kamera alebo diktovanie
    .preview = Prehrať zvuk nahrávania
settings-sound-kind-sign-in = Zvuk prihlásenia
    .description = Keď sa zobrazí pracovná plocha
    .preview = Prehrať zvuk prihlásenia
settings-sound-kind-keyboard = Ťuknutia klávesnice
    .description = Každý kláves na klávesnici na obrazovke
    .preview = Prehrať ťuknutie klávesnice

## Power and battery

settings-power-charging = Nabíja sa
settings-power-charging-at = Nabíja sa výkonom { $power }
settings-power-charging-until-full = Nabíja sa, do úplného nabitia zostáva { $time }
settings-power-charging-at-until-full = Nabíja sa výkonom { $power }, do úplného nabitia zostáva { $time }
settings-power-on-battery = Napájanie z batérie
settings-power-on-battery-using = Napájanie z batérie, spotreba { $power }
settings-power-time-left = Zostáva približne { $time }
settings-power-time-left-using = Zostáva približne { $time }, spotreba { $power }
settings-power-full = Úplne nabitá
settings-power-empty = Vybitá
settings-power-not-charging = Pripojené, nenabíja sa
settings-power-health = Stav batérie
settings-power-capacity = { $full } z pôvodných { $design }
settings-power-cycles = { $count ->
    [one] { $cycles } nabíjací cyklus
    [few] { $cycles } nabíjacie cykly
    [many] { $cycles } nabíjacieho cyklu
   *[other] { $cycles } nabíjacích cyklov
}
settings-power-watt-hours = { NUMBER($value, maximumFractionDigits: 1) } Wh
settings-power-show-percentage = Zobrazovať percentá
settings-power-show-percentage-description = Zobrazí úroveň nabitia v ikone batérie

## Durations, used inside other sentences and as picker options

settings-power-duration-under-minute = menej ako minúta
settings-power-duration-minutes = { $minutes ->
    [one] { $minutes } minúta
    [few] { $minutes } minúty
    [many] { $minutes } minúty
   *[other] { $minutes } minút
}
settings-power-duration-hours = { $hours ->
    [one] { $hours } hodina
    [few] { $hours } hodiny
    [many] { $hours } hodiny
   *[other] { $hours } hodín
}
settings-power-duration-hours-minutes = { $hours ->
    [one] { $hours } hodina
    [few] { $hours } hodiny
    [many] { $hours } hodiny
   *[other] { $hours } hodín
} { $minutes ->
    [one] { $minutes } minúta
    [few] { $minutes } minúty
    [many] { $minutes } minúty
   *[other] { $minutes } minút
}
settings-power-never = Nikdy

## Charge limit

settings-power-limit = Obmedziť nabíjanie
settings-power-limit-failed = Limit sa nepodarilo zmeniť. Skúste to znova.
settings-power-limit-elsewhere-off = Iná aplikácia ho vypla, takže sa batéria nabíja úplne
settings-power-limit-elsewhere-changed = Iná aplikácia zmenila limit na { $level }
settings-power-limit-elsewhere-on = Iná aplikácia zastaví nabíjanie na { $level }
settings-power-limit-automatic = Počítač sám rozhoduje, kedy zastaviť nabíjanie
settings-power-limit-stops-at = Zastaví nabíjanie na { $level }
settings-power-limit-description = Zastaví nabíjanie skôr, aby batéria vydržala dlhšie
settings-power-limit-description-at = Zastaví na { $level }, aby batéria vydržala dlhšie
settings-power-limit-applied = Nabíjanie sa zastaví na { $level }
settings-power-limit-applied-description = Nastavené inou aplikáciou v tomto počítači

## Battery-powered devices

settings-power-devices = Zariadenia
settings-power-device-mouse = Myš
settings-power-device-keyboard = Klávesnica
settings-power-device-headphones = Slúchadlá
settings-power-device-speaker = Reproduktor
settings-power-device-controller = Ovládač
settings-power-device-phone = Telefón
settings-power-device-tablet = Tablet
settings-power-device-pen = Pero
settings-power-device-touchpad = Touchpad
settings-power-device-other = Zariadenie

## Power mode

settings-power-mode = Režim napájania
settings-power-profile-saver = Šetrenie energie
    .description = Pomalší, spotrebuje menej energie
settings-power-profile-balanced = Vyvážený
    .description = Štandardný výkon a spotreba
settings-power-profile-performance = Výkon
    .description = Rýchlejší, spotrebuje viac energie
settings-power-limited = Výkon je momentálne obmedzený
settings-power-limited-lap = Výkon je obmedzený, pretože počítač máte na kolenách
settings-power-limited-hot = Výkon je obmedzený, pretože počítač je príliš horúci
settings-power-limited-lap-hot = Výkon je obmedzený, pretože počítač máte na kolenách a je príliš horúci
settings-power-saver-low-battery = Šetrenie energie pri slabej batérii
settings-power-saver-level = Úroveň batérie pre šetrenie energie

## Keyboard backlight

settings-power-backlight = Podsvietenie klávesnice
settings-power-backlight-off = Vypnuté
settings-power-backlight-low = Slabé
settings-power-backlight-medium = Stredné
settings-power-backlight-high = Silné

## Screen and sleep

settings-power-screen-off = Vypnutie obrazovky
settings-power-dim = Stmaviť pri nečinnosti
settings-power-suspend-plugged-in = Uspať pri pripojení k napájaniu
settings-power-suspend-inactive = Uspať pri nečinnosti
settings-power-suspend-battery = Uspať pri napájaní z batérie
settings-power-button = Tlačidlo napájania
settings-power-button-suspend = Uspať
settings-power-button-ask = Opýtať sa
settings-power-button-nothing = Nerobiť nič

## Keyboard

settings-keyboard-sources = Zdroje vstupu
settings-keyboard-source-edit = Upraviť v aplikácii Keyboards
settings-keyboard-source-up = Posunúť nahor
settings-keyboard-source-down = Posunúť nadol
settings-keyboard-source-remove = Odstrániť
settings-keyboard-add-source-button = Pridať zdroj vstupu
settings-keyboard-own = Vlastné rozloženia a metódy vstupu
settings-keyboard-own-layout = Vytvoriť rozloženie
settings-keyboard-own-layout-description = Začnite z existujúceho rozloženia a zmeňte, čo píšu jeho klávesy
settings-keyboard-own-method = Vytvoriť metódu vstupu
settings-keyboard-own-method-description = Premení, čo píšete, na diakritiku, iné písma alebo slová na výber
settings-keyboard-own-open = Otvoriť Keyboards
settings-keyboard-own-open-description = Upravte rozloženia a metódy vstupu, ktoré ste vytvorili
settings-keyboard-switch-source = Prepnúť zdroj vstupu
settings-keyboard-add-source = Pridať zdroj vstupu
settings-keyboard-typing = Písanie
settings-keyboard-repeat = Opakovanie klávesov
settings-keyboard-repeat-delay = Oneskorenie pred opakovaním
settings-keyboard-repeat-speed = Rýchlosť opakovania
settings-keyboard-caps-lock = Kláves Caps Lock
settings-keyboard-caps-lock-escape = Esc
settings-keyboard-caps-lock-swap-escape = Vymeniť s klávesom Esc
settings-keyboard-caps-lock-nothing = Nič
settings-keyboard-lock-notices = Zobrazovať Caps Lock a Num Lock
settings-keyboard-dictation-on = Zapnuté
settings-keyboard-dictation-off = Vypnuté

## Copilot key

settings-keyboard-copilot = Kláves Copilot
settings-keyboard-copilot-press = Stlačenie
settings-keyboard-copilot-open-app = Otvoriť aplikáciu
settings-keyboard-copilot-nothing = Nič
settings-keyboard-copilot-app = Aplikácia
settings-keyboard-copilot-hold = Podržaním diktovať

## Key names on shortcut labels, as printed on keyboards. Keep them short.

settings-keys-super = Super
settings-keys-ctrl = Ctrl
settings-keys-alt = Alt
settings-keys-shift = Shift
settings-keys-meta = Meta
settings-keys-hyper = Hyper
settings-keys-print-screen = Print Screen
settings-keys-page-up = Page Up
settings-keys-page-down = Page Down
settings-keys-home = Home
settings-keys-end = End
settings-keys-insert = Insert
settings-keys-delete = Delete
settings-keys-tab = Tab
settings-keys-space = Medzerník
settings-keys-enter = Enter
settings-keys-backspace = Backspace
settings-keys-escape = Esc
settings-keys-pause = Pause
settings-keys-scroll-lock = Scroll Lock
settings-keys-caps-lock = Caps Lock
settings-keys-menu = Menu
settings-keys-keypad = Num { $key }
settings-keys-volume-up = Zvýšiť hlasitosť
settings-keys-volume-down = Znížiť hlasitosť
settings-keys-mute = Stlmiť
settings-keys-microphone-mute = Stlmiť mikrofón
settings-keys-play = Prehrať
settings-keys-media-pause = Pozastaviť
settings-keys-stop = Zastaviť
settings-keys-next-track = Ďalšia skladba
settings-keys-previous-track = Predchádzajúca skladba
settings-keys-brightness-up = Zvýšiť jas
settings-keys-brightness-down = Znížiť jas
settings-keys-browser = Prehliadač
settings-keys-home-page = Domovská stránka
settings-keys-search = Hľadať
settings-keys-mail = Pošta
settings-keys-calculator = Kalkulačka
settings-keys-files = Súbory
settings-keys-eject = Vysunúť
settings-keys-power = Napájanie
settings-keys-lock = Zamknúť

## Keyboard shortcuts

settings-shortcuts-title = Klávesové skratky
settings-shortcuts-search = Hľadať skratky
settings-shortcuts-category-system = Systém
settings-shortcuts-category-windows = Okná
settings-shortcuts-category-tiling = Dlaždice
settings-shortcuts-category-workspaces = Pracovné priestory
settings-shortcuts-category-screenshots = Snímky obrazovky
settings-shortcuts-category-media = Médiá
settings-shortcuts-reset = Obnoviť predvolené
settings-shortcuts-no-match = Výrazu „{ $query }“ nezodpovedajú žiadne skratky
settings-shortcuts-or = alebo
settings-shortcuts-not-set = Nenastavené
settings-shortcuts-press-keys = Stlačte požadované klávesy
settings-shortcuts-needs-modifier = Pridajte Ctrl, Alt alebo Super, aby skratka neprekážala pri písaní.
settings-shortcuts-record-description = Stlačte novú skratku. Backspace ju vypne, Esc zruší zmenu.
settings-shortcuts-record-taken = Táto skratka sa už používa pre „{ $name }“. Ak ju nahradíte, tam sa vypne.
settings-shortcuts-replace = Nahradiť
settings-shortcuts-cancel = Zrušiť
settings-shortcuts-custom = Vlastné skratky
settings-shortcuts-untitled = Bez názvu
settings-shortcuts-add = Pridať skratku
settings-shortcuts-edit = Upraviť skratku
settings-shortcuts-custom-name = Názov
settings-shortcuts-custom-command = Príkaz
settings-shortcuts-custom-shortcut = Skratka
settings-shortcuts-custom-taken = Už sa používa pre „{ $name }“. Uložením sa tam vypne.
settings-shortcuts-remove = Odstrániť
settings-shortcuts-save = Uložiť
settings-shortcuts-add-button = Pridať

## Dictation

settings-dictation-title = Diktovanie
settings-dictation-not-installed = Diktovanie nie je v tomto počítači nainštalované
settings-dictation-shortcut = Skratka
settings-dictation-shortcut-another = Iná skratka…
settings-dictation-shortcut-off = Vypnuté
settings-dictation-language = Jazyk
settings-dictation-language-automatic-current = Automaticky ({ $language })
settings-dictation-language-unavailable = Jazyk { $language } nie je v tomto počítači k dispozícii
settings-dictation-engine = Rozpoznávanie reči
settings-dictation-engine-automatic = Automaticky
settings-dictation-models = Rečové modely
settings-dictation-credits = Autori
settings-dictation-credit = { $credit }. Licencia: { $licence }.
settings-dictation-learn-more = Ďalšie informácie

## Dictation models. Sizes are already formatted, such as "600 MB".

settings-dictation-model-failed = Nepodarilo sa stiahnuť: { $reason }
settings-dictation-model-downloading = { $received } z { $total }
settings-dictation-model-installed = V tomto počítači: { $size }
settings-dictation-model-partial = Stiahnuté { $received } z { $total }
settings-dictation-model-size = Na stiahnutie: { $size }
settings-dictation-model-retry = Skúsiť znova
settings-dictation-model-cancel = Zrušiť
settings-dictation-model-resume = Pokračovať
settings-dictation-model-download = Stiahnuť
settings-dictation-model-remove = Odstrániť

## Mouse and touchpad

settings-mouse-mouse = Myš
settings-mouse-primary-button = Hlavné tlačidlo
settings-mouse-primary-button-left = Ľavé
settings-mouse-primary-button-right = Pravé
settings-mouse-speed = Rýchlosť ukazovateľa
settings-mouse-slower = Pomalšie
settings-mouse-faster = Rýchlejšie
settings-mouse-acceleration = Zrýchlenie myši
settings-mouse-natural-scrolling = Prirodzené posúvanie
settings-mouse-touchpad = Touchpad
settings-mouse-touchpad-scroll-speed = Rýchlosť posúvania
settings-mouse-touchpad-tap = Ťuknutie na kliknutie
settings-mouse-touchpad-scroll-with = Posúvanie
settings-mouse-touchpad-two-fingers = Dvoma prstami
settings-mouse-touchpad-scroll-edge = Okrajom
settings-mouse-touchpad-secondary-click = Sekundárne kliknutie
settings-mouse-touchpad-click-corner = Rohom
settings-mouse-touchpad-disable-typing = Vypnúť počas písania
