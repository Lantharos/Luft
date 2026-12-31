## Displays

settings-display-mirror = Dublēt displejus
settings-display-mirrored = Dublēti displeji
settings-display-reset = Atiestatīt
settings-display-apply = Lietot
settings-display-arrangement-main = { $name }, galvenais displejs
settings-display-use = Izmantot šo displeju
settings-display-main = Galvenais displejs
settings-display-resolution-title = Izšķirtspēja
settings-display-resolution = { $width } × { $height }
settings-display-refresh-rate-title = Atsvaidzes intensitāte
settings-display-refresh-rate = { NUMBER($rate, maximumFractionDigits: 2) } Hz
settings-display-touch-taskbar = Skārienuzdevumjosla
settings-display-variable-refresh = Mainīga atsvaidzes intensitāte
settings-display-variable-refresh-description = Ļauj displejam sekot pilnekrāna spēļu kadru nomaiņas ātrumam, lai kustība būtu plūdenāka
settings-display-variable-refresh-off = Izslēgta
settings-display-variable-refresh-games = Spēlēs
settings-display-variable-refresh-fullscreen = Visās pilnekrāna lietotnēs
settings-display-scale = Mērogs
settings-display-orientation = Orientācija
settings-display-orientation-landscape = Ainava
settings-display-orientation-portrait-right = Portrets pa labi
settings-display-orientation-portrait-left = Portrets pa kreisi
settings-display-orientation-landscape-flipped = Ainava, apgriezta

## Display brightness

settings-display-brightness = Spilgtums
settings-display-brightness-label = Displeja { $name } spilgtums
settings-display-brightness-unsupported = Lai spilgtumu mainītu šeit, ieslēdziet DDC/CI displeja izvēlnē
settings-display-brightness-unresponsive = Pašlaik neatbild, drīz tiks mēģināts vēlreiz
settings-display-brightness-external = Ārējie displeji
settings-display-brightness-missing-tool = Lai to spilgtumu mainītu šeit, instalējiet ddcutil
settings-display-brightness-needs-restart = Restartējiet, lai pabeigtu to spilgtuma iestatīšanu
settings-display-brightness-no-access = Lai to spilgtumu mainītu šeit, izrakstieties un pierakstieties vēlreiz

## Night light

settings-display-night-light = Nakts gaisma
settings-display-night-light-description = Siltākas krāsas vakarā, saudzīgākas acīm
settings-display-night-light-schedule = Grafiks
settings-display-night-light-automatic = No saulrieta līdz saullēktam
settings-display-night-light-custom = Pielāgots
settings-display-night-light-from = Ieslēdzas
settings-display-night-light-to = Izslēdzas
settings-display-night-light-warmth = Siltums

## Sound

settings-sound-volume = Skaļums
settings-sound-mute = Izslēgt skaņu: { $name }
settings-sound-unmute = Ieslēgt skaņu: { $name }
settings-sound-balance = Balanss
settings-sound-balance-center = Centrā
settings-sound-balance-left = { $share } pa kreisi
settings-sound-balance-right = { $share } pa labi
settings-sound-louder = Atļaut skaļumu virs 100 %
settings-sound-louder-description = Lielā skaļumā skaņa var kropļoties
settings-sound-input-level = Ievades līmenis
settings-sound-apps = Lietotņu skaļums
settings-sound-app-output = Lietotnes { $app } izvade
settings-sound-profiles = Ierīču profili

## System sounds

settings-sound-system = Sistēmas skaņas
settings-sound-kind-notifications = Paziņojumi
    .description = Klusē režīmā Netraucēt, spēļu un ekrāna kopīgošanas laikā
    .preview = Atskaņot paziņojuma skaņu
settings-sound-kind-devices = Ierīces un uzlāde
    .description = Ierīces vai lādētāja pievienošana un zems akumulatora uzlādes līmenis
    .preview = Atskaņot ierīces skaņu
settings-sound-kind-volume = Skaļuma maiņas skaņa
    .description = Klikšķis, kad maināt skaļumu
    .preview = Atskaņot skaļuma klikšķi
settings-sound-kind-screenshots = Ekrānuzņēmumi
    .description = Slēdža skaņa, kad tiek saglabāts ekrānuzņēmums
    .preview = Atskaņot slēdža skaņu
settings-sound-kind-recording = Ierakstīšana
    .description = Kad sākas un beidzas ekrāna ierakstīšana, kameras izmantošana vai diktēšana
    .preview = Atskaņot ierakstīšanas skaņu
settings-sound-kind-sign-in = Pierakstīšanās skaņa
    .description = Kad parādās jūsu darbvirsma
    .preview = Atskaņot pierakstīšanās skaņu
settings-sound-kind-keyboard = Taustiņu skaņas
    .description = Katrs ekrāntastatūras taustiņš
    .preview = Atskaņot taustiņa skaņu

## Power and battery

settings-power-charging = Notiek uzlāde
settings-power-charging-at = Notiek uzlāde, { $power }
settings-power-charging-until-full = Notiek uzlāde, līdz pilnai uzlādei: { $time }
settings-power-charging-at-until-full = Notiek uzlāde, { $power }, līdz pilnai uzlādei: { $time }
settings-power-on-battery = Darbojas ar akumulatoru
settings-power-on-battery-using = Darbojas ar akumulatoru, patēriņš { $power }
settings-power-time-left = Atlikušais laiks: aptuveni { $time }
settings-power-time-left-using = Atlikušais laiks: aptuveni { $time }, patēriņš { $power }
settings-power-full = Pilnībā uzlādēts
settings-power-empty = Izlādējies
settings-power-not-charging = Pievienots barošanai, netiek uzlādēts
settings-power-health = Akumulatora stāvoklis
settings-power-capacity = { $full } no sākotnējās ietilpības { $design }
settings-power-cycles = { $count ->
    [zero] { $cycles } uzlādes cikli
    [one] { $cycles } uzlādes cikls
   *[other] { $cycles } uzlādes cikli
}
settings-power-watt-hours = { NUMBER($value, maximumFractionDigits: 1) } Wh
settings-power-show-percentage = Rādīt procentus
settings-power-show-percentage-description = Rāda akumulatora uzlādes līmeni akumulatora ikonā

## Durations, used inside other sentences and as picker options

settings-power-duration-under-minute = mazāk nekā minūte
settings-power-duration-minutes = { $minutes ->
    [zero] { $minutes } minūtes
    [one] { $minutes } minūte
   *[other] { $minutes } minūtes
}
settings-power-duration-hours = { $hours ->
    [zero] { $hours } stundas
    [one] { $hours } stunda
   *[other] { $hours } stundas
}
settings-power-duration-hours-minutes = { $hours ->
    [zero] { $hours } stundas
    [one] { $hours } stunda
   *[other] { $hours } stundas
} { $minutes ->
    [zero] { $minutes } minūtes
    [one] { $minutes } minūte
   *[other] { $minutes } minūtes
}
settings-power-never = Nekad

## Charge limit

settings-power-limit = Ierobežot uzlādi
settings-power-limit-failed = Ierobežojumu neizdevās mainīt. Mēģiniet vēlreiz.
settings-power-limit-elsewhere-off = Cita lietotne to izslēdza, tāpēc akumulators tiek uzlādēts pilnībā
settings-power-limit-elsewhere-changed = Cita lietotne mainīja ierobežojumu uz { $level }
settings-power-limit-elsewhere-on = Cita lietotne aptur uzlādi pie { $level }
settings-power-limit-automatic = Dators pats izlemj, kad apturēt uzlādi
settings-power-limit-stops-at = Uzlāde tiek apturēta pie { $level }
settings-power-limit-description = Aptur uzlādi agrāk, lai akumulators kalpotu ilgāk
settings-power-limit-description-at = Aptur pie { $level }, lai akumulators kalpotu ilgāk
settings-power-limit-applied = Uzlāde tiek apturēta pie { $level }
settings-power-limit-applied-description = Iestatījusi cita lietotne šajā datorā

## Battery-powered devices

settings-power-devices = Ierīces
settings-power-device-mouse = Pele
settings-power-device-keyboard = Tastatūra
settings-power-device-headphones = Austiņas
settings-power-device-speaker = Skaļrunis
settings-power-device-controller = Kontrolieris
settings-power-device-phone = Tālrunis
settings-power-device-tablet = Planšetdators
settings-power-device-pen = Pildspalva
settings-power-device-touchpad = Skārienpaliktnis
settings-power-device-other = Ierīce

## Power mode

settings-power-mode = Enerģijas režīms
settings-power-profile-saver = Enerģijas taupīšana
    .description = Lēnāk, mazāks enerģijas patēriņš
settings-power-profile-balanced = Līdzsvarots
    .description = Standarta veiktspēja un enerģijas patēriņš
settings-power-profile-performance = Veiktspēja
    .description = Ātrāk, lielāks enerģijas patēriņš
settings-power-limited = Veiktspēja pašlaik ir ierobežota
settings-power-limited-lap = Veiktspēja ir ierobežota, jo dators atrodas uz jūsu ceļgaliem
settings-power-limited-hot = Veiktspēja ir ierobežota, jo dators ir pārāk karsts
settings-power-limited-lap-hot = Veiktspēja ir ierobežota, jo dators atrodas uz jūsu ceļgaliem un ir pārāk karsts
settings-power-saver-low-battery = Enerģijas taupīšana, kad akumulators ir gandrīz tukšs
settings-power-saver-level = Akumulatora līmenis enerģijas taupīšanai

## Keyboard backlight

settings-power-backlight = Tastatūras apgaismojums
settings-power-backlight-off = Izslēgts
settings-power-backlight-low = Vājš
settings-power-backlight-medium = Vidējs
settings-power-backlight-high = Spēcīgs

## Screen and sleep

settings-power-screen-off = Izslēgt ekrānu pēc
settings-power-dim = Aptumšot neaktivitātes laikā
settings-power-suspend-plugged-in = Miega režīms, kad pievienots barošanai
settings-power-suspend-inactive = Miega režīms neaktivitātes laikā
settings-power-suspend-battery = Miega režīms, darbojoties ar akumulatoru
settings-power-button = Barošanas poga
settings-power-button-suspend = Miega režīms
settings-power-button-ask = Jautāt, ko darīt
settings-power-button-nothing = Neko nedarīt

## Keyboard

settings-keyboard-sources = Ievades avoti
settings-keyboard-source-edit = Rediģēt lietotnē Keyboards
settings-keyboard-source-up = Pārvietot augšup
settings-keyboard-source-down = Pārvietot lejup
settings-keyboard-source-remove = Noņemt
settings-keyboard-add-source-button = Pievienot ievades avotu
settings-keyboard-own = Jūsu izkārtojumi un ievades metodes
settings-keyboard-own-layout = Izveidot izkārtojumu
settings-keyboard-own-layout-description = Sāciet no esoša izkārtojuma un mainiet, ko raksta tā taustiņi
settings-keyboard-own-method = Izveidot ievades metodi
settings-keyboard-own-method-description = Pārvērtiet rakstīto par burtiem ar diakritiskajām zīmēm, citu rakstību vai vārdiem, no kuriem izvēlēties
settings-keyboard-own-open = Atvērt Keyboards
settings-keyboard-own-open-description = Rediģēt jūsu izveidotos izkārtojumus un ievades metodes
settings-keyboard-switch-source = Pārslēgt ievades avotu
settings-keyboard-add-source = Pievienot ievades avotu
settings-keyboard-typing = Rakstīšana
settings-keyboard-repeat = Taustiņu atkārtošana
settings-keyboard-repeat-delay = Aizture pirms atkārtošanas
settings-keyboard-repeat-speed = Atkārtošanas ātrums
settings-keyboard-caps-lock = Caps Lock taustiņš
settings-keyboard-caps-lock-escape = Esc
settings-keyboard-caps-lock-swap-escape = Apmainīt ar Esc
settings-keyboard-caps-lock-nothing = Nekas
settings-keyboard-lock-notices = Rādīt Caps Lock un Num Lock
settings-keyboard-dictation-on = Ieslēgta
settings-keyboard-dictation-off = Izslēgta

## Copilot key

settings-keyboard-copilot = Copilot taustiņš
settings-keyboard-copilot-press = Nospiešana
settings-keyboard-copilot-open-app = Atvērt lietotni
settings-keyboard-copilot-nothing = Neko nedarīt
settings-keyboard-copilot-app = Lietotne
settings-keyboard-copilot-hold = Turēt, lai diktētu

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
settings-keys-space = Atstarpe
settings-keys-enter = Enter
settings-keys-backspace = Backspace
settings-keys-escape = Esc
settings-keys-pause = Pause
settings-keys-scroll-lock = Scroll Lock
settings-keys-caps-lock = Caps Lock
settings-keys-menu = Izvēlne
settings-keys-keypad = Num { $key }
settings-keys-volume-up = Skaļāk
settings-keys-volume-down = Klusāk
settings-keys-mute = Izslēgt skaņu
settings-keys-microphone-mute = Izslēgt mikrofonu
settings-keys-play = Atskaņot
settings-keys-media-pause = Pauze
settings-keys-stop = Apturēt
settings-keys-next-track = Nākamais ieraksts
settings-keys-previous-track = Iepriekšējais ieraksts
settings-keys-brightness-up = Spilgtāk
settings-keys-brightness-down = Tumšāk
settings-keys-browser = Pārlūks
settings-keys-home-page = Sākumlapa
settings-keys-search = Meklēt
settings-keys-mail = Pasts
settings-keys-calculator = Kalkulators
settings-keys-files = Faili
settings-keys-eject = Izstumt
settings-keys-power = Barošana
settings-keys-lock = Bloķēt

## Keyboard shortcuts

settings-shortcuts-title = Īsinājumtaustiņi
settings-shortcuts-search = Meklēt īsinājumtaustiņus
settings-shortcuts-category-system = Sistēma
settings-shortcuts-category-windows = Logi
settings-shortcuts-category-tiling = Flīzes
settings-shortcuts-category-workspaces = Darbvietas
settings-shortcuts-category-screenshots = Ekrānuzņēmumi
settings-shortcuts-category-media = Multivide
settings-shortcuts-reset = Atjaunot noklusējumu
settings-shortcuts-no-match = Neviens īsinājumtaustiņš neatbilst vaicājumam „{ $query }“
settings-shortcuts-or = vai
settings-shortcuts-not-set = Nav iestatīts
settings-shortcuts-press-keys = Nospiediet vajadzīgos taustiņus
settings-shortcuts-needs-modifier = Pievienojiet Ctrl, Alt vai Super, lai īsinājumtaustiņš netraucētu rakstīšanai.
settings-shortcuts-record-description = Nospiediet jauno īsinājumtaustiņu. Backspace to izslēdz, Esc atceļ.
settings-shortcuts-record-taken = Šis īsinājumtaustiņš jau tiek izmantots darbībai „{ $name }“. Ja to aizstāsit, tur tas tiks izslēgts.
settings-shortcuts-replace = Aizstāt
settings-shortcuts-cancel = Atcelt
settings-shortcuts-custom = Pielāgoti īsinājumtaustiņi
settings-shortcuts-untitled = Bez nosaukuma
settings-shortcuts-add = Pievienot īsinājumtaustiņu
settings-shortcuts-edit = Rediģēt īsinājumtaustiņu
settings-shortcuts-custom-name = Nosaukums
settings-shortcuts-custom-command = Komanda
settings-shortcuts-custom-shortcut = Īsinājumtaustiņš
settings-shortcuts-custom-taken = Jau tiek izmantots darbībai „{ $name }“. Saglabājot to, tur tas tiks izslēgts.
settings-shortcuts-remove = Noņemt
settings-shortcuts-save = Saglabāt
settings-shortcuts-add-button = Pievienot

## Dictation

settings-dictation-title = Diktēšana
settings-dictation-not-installed = Diktēšana šajā datorā nav instalēta
settings-dictation-shortcut = Īsinājumtaustiņš
settings-dictation-shortcut-another = Cits īsinājumtaustiņš…
settings-dictation-shortcut-off = Izslēgts
settings-dictation-language = Valoda
settings-dictation-language-automatic-current = Automātiski ({ $language })
settings-dictation-language-unavailable = Šī valoda šajā datorā nav pieejama: { $language }
settings-dictation-engine = Runas atpazinējs
settings-dictation-engine-automatic = Automātiski
settings-dictation-models = Runas modeļi
settings-dictation-credits = Autori
settings-dictation-credit = { $credit }. Licence: { $licence }.
settings-dictation-learn-more = Uzzināt vairāk

## Dictation models. Sizes are already formatted, such as "600 MB".

settings-dictation-model-failed = Neizdevās lejupielādēt: { $reason }
settings-dictation-model-downloading = { $received } no { $total }
settings-dictation-model-installed = Šajā datorā: { $size }
settings-dictation-model-partial = Lejupielādēti { $received } no { $total }
settings-dictation-model-size = Lejupielādējamais apjoms: { $size }
settings-dictation-model-retry = Mēģināt vēlreiz
settings-dictation-model-cancel = Atcelt
settings-dictation-model-resume = Turpināt
settings-dictation-model-download = Lejupielādēt
settings-dictation-model-remove = Noņemt

## Mouse and touchpad

settings-mouse-mouse = Pele
settings-mouse-primary-button = Primārā poga
settings-mouse-primary-button-left = Kreisā
settings-mouse-primary-button-right = Labā
settings-mouse-speed = Rādītāja ātrums
settings-mouse-slower = Lēnāk
settings-mouse-faster = Ātrāk
settings-mouse-acceleration = Peles paātrinājums
settings-mouse-natural-scrolling = Dabiskā ritināšana
settings-mouse-touchpad = Skārienpaliktnis
settings-mouse-touchpad-scroll-speed = Ritināšanas ātrums
settings-mouse-touchpad-tap = Pieskarties, lai noklikšķinātu
settings-mouse-touchpad-scroll-with = Ritināšana
settings-mouse-touchpad-two-fingers = Ar diviem pirkstiem
settings-mouse-touchpad-scroll-edge = Gar malu
settings-mouse-touchpad-secondary-click = Sekundārais klikšķis
settings-mouse-touchpad-click-corner = Stūris
settings-mouse-touchpad-disable-typing = Atspējot rakstīšanas laikā
