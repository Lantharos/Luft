## Displays

settings-display-mirror = Dubliuoti ekranus
settings-display-mirrored = Dubliuojami ekranai
settings-display-reset = Atkurti
settings-display-apply = Taikyti
settings-display-arrangement-main = { $name }, pagrindinis ekranas
settings-display-use = Naudoti šį ekraną
settings-display-main = Pagrindinis ekranas
settings-display-resolution-title = Skyra
settings-display-resolution = { $width } × { $height }
settings-display-refresh-rate-title = Atnaujinimo dažnis
settings-display-refresh-rate = { NUMBER($rate, maximumFractionDigits: 2) } Hz
settings-display-touch-taskbar = Liečiamoji užduočių juosta
settings-display-variable-refresh = Kintamas atnaujinimo dažnis
settings-display-variable-refresh-description = Ekranas prisitaiko prie viso ekrano žaidimų kadrų dažnio, todėl judesys sklandesnis
settings-display-variable-refresh-off = Išjungta
settings-display-variable-refresh-games = Žaidimuose
settings-display-variable-refresh-fullscreen = Visose viso ekrano programose
settings-display-scale = Mastelis
settings-display-orientation = Padėtis
settings-display-orientation-landscape = Gulsčia
settings-display-orientation-portrait-right = Stačia, pasukta į dešinę
settings-display-orientation-portrait-left = Stačia, pasukta į kairę
settings-display-orientation-landscape-flipped = Gulsčia, apversta

## Display brightness

settings-display-brightness = Šviesumas
settings-display-brightness-label = { $name } šviesumas
settings-display-brightness-unsupported = Kad galėtumėte jį keisti čia, ekrano meniu įjunkite DDC/CI
settings-display-brightness-unresponsive = Šiuo metu neatsako, netrukus bus bandoma dar kartą
settings-display-brightness-external = Išoriniai monitoriai
settings-display-brightness-missing-tool = Kad galėtumėte keisti jų šviesumą čia, įdiekite ddcutil
settings-display-brightness-needs-restart = Paleiskite iš naujo, kad būtų baigtas jų šviesumo nustatymas
settings-display-brightness-no-access = Kad galėtumėte keisti jų šviesumą čia, atsijunkite ir vėl prisijunkite

## Night light

settings-display-night-light = Naktinė šviesa
settings-display-night-light-description = Vakare šiltesnės spalvos, kurios mažiau vargina akis
settings-display-night-light-schedule = Tvarkaraštis
settings-display-night-light-automatic = Nuo saulėlydžio iki saulėtekio
settings-display-night-light-custom = Pasirinktinis
settings-display-night-light-from = Įjungiama
settings-display-night-light-to = Išjungiama
settings-display-night-light-warmth = Šiltumas

## Sound

settings-sound-volume = Garsumas
settings-sound-mute = Nutildyti: { $name }
settings-sound-unmute = Įjungti garsą: { $name }
settings-sound-balance = Balansas
settings-sound-balance-center = Centre
settings-sound-balance-left = Kairėn { $share }
settings-sound-balance-right = Dešinėn { $share }
settings-sound-louder = Leisti garsiau nei 100 %
settings-sound-louder-description = Didesniu garsumu garsas gali būti iškraipytas
settings-sound-input-level = Įvesties lygis
settings-sound-apps = Programų garsumas
settings-sound-app-output = Kur leisti programos { $app } garsą
settings-sound-profiles = Įrenginių profiliai

## System sounds

settings-sound-system = Sistemos garsai
settings-sound-kind-notifications = Pranešimai
    .description = Nutyla, kai įjungta Netrukdyti, žaidžiama ar bendrinamas ekranas
    .preview = Paleisti pranešimo garsą
settings-sound-kind-devices = Įrenginiai ir įkrovimas
    .description = Prijungus įrenginį ar įkroviklį ir kai akumuliatorius beveik išsikrovęs
    .preview = Paleisti įrenginio garsą
settings-sound-kind-volume = Garsumo keitimo garsas
    .description = Spragtelėjimas keičiant garsumą
    .preview = Paleisti garsumo spragtelėjimą
settings-sound-kind-screenshots = Ekrano kopijos
    .description = Užrakto spragtelėjimas įrašius ekrano kopiją
    .preview = Paleisti užrakto garsą
settings-sound-kind-recording = Įrašymas
    .description = Kai pradedamas ir baigiamas ekrano įrašas, kameros naudojimas ar diktavimas
    .preview = Paleisti įrašymo garsą
settings-sound-kind-sign-in = Prisijungimo garsas
    .description = Kai atsiranda darbalaukis
    .preview = Paleisti prisijungimo garsą
settings-sound-kind-keyboard = Klavišų paspaudimai
    .description = Kiekvienas ekrano klaviatūros klavišas
    .preview = Paleisti klavišo paspaudimo garsą

## Power and battery

settings-power-charging = Įkraunama
settings-power-charging-at = Įkraunama, galia { $power }
settings-power-charging-until-full = Įkraunama, iki visiško įkrovimo liko { $time }
settings-power-charging-at-until-full = Įkraunama, galia { $power }, iki visiško įkrovimo liko { $time }
settings-power-on-battery = Maitinama iš akumuliatoriaus
settings-power-on-battery-using = Maitinama iš akumuliatoriaus, naudojama { $power }
settings-power-time-left = Liko maždaug { $time }
settings-power-time-left-using = Liko maždaug { $time }, naudojama { $power }
settings-power-full = Visiškai įkrautas
settings-power-empty = Išsikrovęs
settings-power-not-charging = Prijungtas prie maitinimo, neįkraunamas
settings-power-health = Akumuliatoriaus būklė
settings-power-capacity = { $full } iš pradinių { $design }
settings-power-cycles = { $count ->
    [one] { $cycles } įkrovimo ciklas
    [few] { $cycles } įkrovimo ciklai
    [many] { $cycles } įkrovimo ciklo
   *[other] { $cycles } įkrovimo ciklų
}
settings-power-watt-hours = { NUMBER($value, maximumFractionDigits: 1) } Wh
settings-power-show-percentage = Rodyti procentus
settings-power-show-percentage-description = Akumuliatoriaus įkrovos lygis rodomas akumuliatoriaus piktogramoje

## Durations, used inside other sentences and as picker options

settings-power-duration-under-minute = mažiau nei minutė
settings-power-duration-minutes = { $minutes ->
    [one] { $minutes } minutė
    [few] { $minutes } minutės
    [many] { $minutes } minutės
   *[other] { $minutes } minučių
}
settings-power-duration-hours = { $hours ->
    [one] { $hours } valanda
    [few] { $hours } valandos
    [many] { $hours } valandos
   *[other] { $hours } valandų
}
settings-power-duration-hours-minutes = { $hours ->
    [one] { $hours } valanda
    [few] { $hours } valandos
    [many] { $hours } valandos
   *[other] { $hours } valandų
} { $minutes ->
    [one] { $minutes } minutė
    [few] { $minutes } minutės
    [many] { $minutes } minutės
   *[other] { $minutes } minučių
}
settings-power-never = Niekada

## Charge limit

settings-power-limit = Riboti įkrovimą
settings-power-limit-failed = Nepavyko pakeisti ribos. Bandykite dar kartą.
settings-power-limit-elsewhere-off = Kita programa ją išjungė, todėl akumuliatorius įkraunamas visiškai
settings-power-limit-elsewhere-changed = Kita programa pakeitė ribą į { $level }
settings-power-limit-elsewhere-on = Kita programa sustabdo įkrovimą ties { $level }
settings-power-limit-automatic = Kada nustoti įkrauti, sprendžia kompiuteris
settings-power-limit-stops-at = Įkrovimas sustabdomas ties { $level }
settings-power-limit-description = Įkrovimas sustabdomas anksčiau, kad akumuliatorius tarnautų ilgiau
settings-power-limit-description-at = Sustabdoma ties { $level }, kad akumuliatorius tarnautų ilgiau
settings-power-limit-applied = Įkrovimas sustabdomas ties { $level }
settings-power-limit-applied-description = Nustatė kita šio kompiuterio programa

## Battery-powered devices

settings-power-devices = Įrenginiai
settings-power-device-mouse = Pelė
settings-power-device-keyboard = Klaviatūra
settings-power-device-headphones = Ausinės
settings-power-device-speaker = Garsiakalbis
settings-power-device-controller = Žaidimų valdiklis
settings-power-device-phone = Telefonas
settings-power-device-tablet = Planšetinis kompiuteris
settings-power-device-pen = Rašiklis
settings-power-device-touchpad = Jutiklinis kilimėlis
settings-power-device-other = Įrenginys

## Power mode

settings-power-mode = Maitinimo režimas
settings-power-profile-saver = Energijos taupymas
    .description = Lėčiau, bet naudojama mažiau energijos
settings-power-profile-balanced = Subalansuotas
    .description = Įprastas našumas ir energijos naudojimas
settings-power-profile-performance = Našumas
    .description = Greičiau, bet naudojama daugiau energijos
settings-power-limited = Šiuo metu našumas ribojamas
settings-power-limited-lap = Našumas ribojamas, nes kompiuteris laikomas ant kelių
settings-power-limited-hot = Našumas ribojamas, nes kompiuteris per daug įkaito
settings-power-limited-lap-hot = Našumas ribojamas, nes kompiuteris laikomas ant kelių ir per daug įkaito
settings-power-saver-low-battery = Energijos taupymas, kai akumuliatorius senka
settings-power-saver-level = Akumuliatoriaus lygis energijos taupymui

## Keyboard backlight

settings-power-backlight = Klaviatūros apšvietimas
settings-power-backlight-off = Išjungtas
settings-power-backlight-low = Silpnas
settings-power-backlight-medium = Vidutinis
settings-power-backlight-high = Stiprus

## Screen and sleep

settings-power-screen-off = Laikas iki ekrano išjungimo
settings-power-dim = Pritemdyti, kai neaktyvus
settings-power-suspend-plugged-in = Miego režimas, kai prijungtas prie maitinimo
settings-power-suspend-inactive = Miego režimas, kai neaktyvus
settings-power-suspend-battery = Miego režimas, kai maitinama iš akumuliatoriaus
settings-power-button = Maitinimo mygtukas
settings-power-button-suspend = Miego režimas
settings-power-button-ask = Klausti, ką daryti
settings-power-button-nothing = Nieko nedaryti

## Keyboard

settings-keyboard-sources = Įvesties šaltiniai
settings-keyboard-source-edit = Redaguoti programoje Keyboards
settings-keyboard-source-up = Perkelti aukštyn
settings-keyboard-source-down = Perkelti žemyn
settings-keyboard-source-remove = Pašalinti
settings-keyboard-add-source-button = Pridėti įvesties šaltinį
settings-keyboard-own = Jūsų išdėstymai ir įvesties būdai
settings-keyboard-own-layout = Sukurti išdėstymą
settings-keyboard-own-layout-description = Pasirinkite išdėstymą ir pakeiskite, ką rašo jo klavišai
settings-keyboard-own-method = Sukurti įvesties būdą
settings-keyboard-own-method-description = Tai, ką rašote, paverskite diakritiniais ženklais, kitais raštais ar žodžiais, iš kurių galima rinktis
settings-keyboard-own-open = Atidaryti Keyboards
settings-keyboard-own-open-description = Redaguokite savo sukurtus išdėstymus ir įvesties būdus
settings-keyboard-switch-source = Perjungti įvesties šaltinį
settings-keyboard-add-source = Pridėti įvesties šaltinį
settings-keyboard-typing = Rašymas
settings-keyboard-repeat = Klavišų kartojimas
settings-keyboard-repeat-delay = Delsa prieš kartojimą
settings-keyboard-repeat-speed = Kartojimo sparta
settings-keyboard-caps-lock = Caps Lock klavišas
settings-keyboard-caps-lock-escape = Esc
settings-keyboard-caps-lock-swap-escape = Sukeisti su Esc
settings-keyboard-caps-lock-nothing = Nieko
settings-keyboard-lock-notices = Rodyti Caps Lock ir Num Lock
settings-keyboard-dictation-on = Įjungta
settings-keyboard-dictation-off = Išjungta

## Copilot key

settings-keyboard-copilot = Copilot klavišas
settings-keyboard-copilot-press = Paspaudimas
settings-keyboard-copilot-open-app = Atidaryti programą
settings-keyboard-copilot-nothing = Nieko
settings-keyboard-copilot-app = Programa
settings-keyboard-copilot-hold = Laikyti diktavimui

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
settings-keys-space = Tarpas
settings-keys-enter = Enter
settings-keys-backspace = Backspace
settings-keys-escape = Esc
settings-keys-pause = Pause
settings-keys-scroll-lock = Scroll Lock
settings-keys-caps-lock = Caps Lock
settings-keys-menu = Meniu
settings-keys-keypad = Num { $key }
settings-keys-volume-up = Garsiau
settings-keys-volume-down = Tyliau
settings-keys-mute = Nutildyti
settings-keys-microphone-mute = Nutildyti mikrofoną
settings-keys-play = Leisti
settings-keys-media-pause = Pristabdyti
settings-keys-stop = Stabdyti
settings-keys-next-track = Kitas takelis
settings-keys-previous-track = Ankstesnis takelis
settings-keys-brightness-up = Šviesiau
settings-keys-brightness-down = Tamsiau
settings-keys-browser = Naršyklė
settings-keys-home-page = Pagrindinis puslapis
settings-keys-search = Paieška
settings-keys-mail = Paštas
settings-keys-calculator = Skaičiuotuvas
settings-keys-files = Failai
settings-keys-eject = Išstumti
settings-keys-power = Maitinimas
settings-keys-lock = Užrakinti

## Keyboard shortcuts

settings-shortcuts-title = Spartieji klavišai
settings-shortcuts-search = Ieškoti sparčiųjų klavišų
settings-shortcuts-category-system = Sistema
settings-shortcuts-category-windows = Langai
settings-shortcuts-category-tiling = Išklotinė
settings-shortcuts-category-workspaces = Darbo sritys
settings-shortcuts-category-screenshots = Ekrano kopijos
settings-shortcuts-category-media = Medija
settings-shortcuts-reset = Atkurti numatytąjį
settings-shortcuts-no-match = Pagal „{ $query }“ sparčiųjų klavišų nerasta
settings-shortcuts-or = arba
settings-shortcuts-not-set = Nenustatyta
settings-shortcuts-press-keys = Paspauskite norimus klavišus
settings-shortcuts-needs-modifier = Pridėkite Ctrl, Alt arba Super, kad spartusis klavišas netrukdytų rašyti.
settings-shortcuts-record-description = Paspauskite naują spartųjį klavišą. Backspace jį išjungia, Esc atšaukia.
settings-shortcuts-record-taken = Šis spartusis klavišas jau naudojamas veiksmui „{ $name }“. Jį pakeitus, ten jis bus išjungtas.
settings-shortcuts-replace = Pakeisti
settings-shortcuts-cancel = Atšaukti
settings-shortcuts-custom = Pasirinktiniai spartieji klavišai
settings-shortcuts-untitled = Be pavadinimo
settings-shortcuts-add = Pridėti spartųjį klavišą
settings-shortcuts-edit = Redaguoti spartųjį klavišą
settings-shortcuts-custom-name = Pavadinimas
settings-shortcuts-custom-command = Komanda
settings-shortcuts-custom-shortcut = Spartusis klavišas
settings-shortcuts-custom-taken = Jau naudojamas veiksmui „{ $name }“. Įrašius, ten jis bus išjungtas.
settings-shortcuts-remove = Pašalinti
settings-shortcuts-save = Įrašyti
settings-shortcuts-add-button = Pridėti

## Dictation

settings-dictation-title = Diktavimas
settings-dictation-not-installed = Diktavimas šiame kompiuteryje neįdiegtas
settings-dictation-shortcut = Spartusis klavišas
settings-dictation-shortcut-another = Kitas spartusis klavišas…
settings-dictation-shortcut-off = Išjungta
settings-dictation-language = Kalba
settings-dictation-language-automatic-current = Automatiškai ({ $language })
settings-dictation-language-unavailable = Ši kalba šiame kompiuteryje nepasiekiama: { $language }
settings-dictation-engine = Kalbos atpažinimas
settings-dictation-engine-automatic = Automatiškai
settings-dictation-models = Kalbos modeliai
settings-dictation-credits = Autoriai
settings-dictation-credit = { $credit }. Licencija: { $licence }.
settings-dictation-learn-more = Sužinoti daugiau

## Dictation models. Sizes are already formatted, such as "600 MB".

settings-dictation-model-failed = Nepavyko atsisiųsti: { $reason }
settings-dictation-model-downloading = { $received } iš { $total }
settings-dictation-model-installed = Šiame kompiuteryje: { $size }
settings-dictation-model-partial = Atsisiųsta { $received } iš { $total }
settings-dictation-model-size = Atsisiųsti reikia { $size }
settings-dictation-model-retry = Bandyti dar kartą
settings-dictation-model-cancel = Atšaukti
settings-dictation-model-resume = Tęsti
settings-dictation-model-download = Atsisiųsti
settings-dictation-model-remove = Pašalinti

## Mouse and touchpad

settings-mouse-mouse = Pelė
settings-mouse-primary-button = Pagrindinis mygtukas
settings-mouse-primary-button-left = Kairysis
settings-mouse-primary-button-right = Dešinysis
settings-mouse-speed = Žymiklio greitis
settings-mouse-slower = Lėčiau
settings-mouse-faster = Greičiau
settings-mouse-acceleration = Pelės pagreitis
settings-mouse-natural-scrolling = Natūralusis slinkimas
settings-mouse-touchpad = Jutiklinis kilimėlis
settings-mouse-touchpad-scroll-speed = Slinkimo greitis
settings-mouse-touchpad-tap = Spustelėjimas bakstelėjus
settings-mouse-touchpad-scroll-with = Slinkti
settings-mouse-touchpad-two-fingers = Dviem pirštais
settings-mouse-touchpad-scroll-edge = Kraštu
settings-mouse-touchpad-secondary-click = Antrinis spustelėjimas
settings-mouse-touchpad-click-corner = Kampu
settings-mouse-touchpad-disable-typing = Išjungti rašant
