## Buttons used across steps

setup-continue = Tęsti
setup-back = Atgal
setup-cancel = Atšaukti
setup-not-now = Ne dabar
setup-try-again = Bandyti dar kartą
setup-restart = Paleisti iš naujo
setup-restart-now = Paleisti iš naujo dabar
setup-restart-later = Paleisti iš naujo vėliau
setup-saving = Įrašoma

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Diegiama sistema Luft
setup-installing-progress = Diegiama, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Ieškoti
setup-picker-no-match = Nieko nerasta

## Welcome step: language, keyboard and time zone

setup-region-title = Sveiki atvykę į Luft
setup-region-language = Kalba
setup-region-keyboard = Klaviatūra
setup-region-time-zone = Laiko juosta
setup-region-intro-guessed-computer = Pradėkime. Šiuos nustatymus parinkome pagal jūsų kompiuterį, tad pakeiskite tai, kas netinka.
setup-region-intro-guessed = Pradėkime. Parinkome { $guesses }, tad pakeiskite tai, kas netinka.
setup-region-guess-from-computer = { $fields } pagal jūsų kompiuterį
setup-region-guess-from-network = { $fields } pagal jūsų tinklą
setup-region-field-language = kalbą
setup-region-field-keyboard = klaviatūrą
setup-region-field-time-zone = laiko juostą

## Where Luft goes

setup-destination-choose-title = Kur įdiegti Luft?
setup-destination-choose-description = Pasirinkite, kaip sistema Luft bus įdiegta šiame kompiuteryje. Niekas nepasikeis, kol nepatvirtinsite.
setup-destination-alongside-title = Atlaisvinti vietos šalia Windows
setup-destination-alongside-description = Windows sumažinama, kad atsirastų vietos sistemai Luft. Jūsų failai sistemoje Windows lieka nepakeisti.
setup-destination-whole-title = Pasirinkite diską
setup-destination-whole-description = Luft užims visą diską. Viskas, kas jame yra, bus ištrinta.
setup-destination-custom-title = Pasirinkite vietą sistemai Luft
setup-destination-custom-description = Diskus paruoškite patys programoje Diskai.
setup-destination-meet-title = Šalia Windows
setup-destination-meet-description = Meet Luft jau paruošė vietos, todėl Windows lieka visiškai nepakeista.
setup-destination-meet-drive-title = Diske { $drive }
setup-destination-meet-drive-description = Meet Luft jau paruošė vietos kitame diske, o Luft pasileidžia iš ten su savo paleidimo failais.
setup-destination-looking = Tikrinami diskai

setup-destination-meet-choice = Šalia Windows
setup-destination-meet-choice-description = Naudoti { $size }, kuriuos Meet Luft paruošė šalia Windows.
setup-destination-meet-drive-choice = Diske { $drive }
setup-destination-meet-drive-choice-description = Naudoti { $size }, kuriuos Meet Luft paruošė diske { $drive }.
setup-destination-alongside-choice = Šalia { $windows }
setup-destination-alongside-choice-description = Palikti Windows ir jos failus, o dalį disko skirti sistemai Luft.
setup-destination-whole-choice = Naudoti visą diską
setup-destination-whole-choice-description = Ištrinti diską ir visą jį skirti sistemai Luft.
setup-destination-try-choice = Tik išbandyti Luft
setup-destination-custom-choice = Pasirinktinai
setup-destination-custom-choice-description = Patys sutvarkykite skaidinius programoje Diskai.

setup-destination-more-options = Daugiau parinkčių
setup-destination-starting = Paleidžiama
setup-destination-install = Įdiegti Luft

## Confirming where Luft goes

setup-confirm-erase-title = Ištrinti diską { $drive }?
setup-confirm-shrink-title = Sumažinti Windows iki { $size }?
setup-confirm-meet-title = Įdiegti Luft šalia Windows?
setup-confirm-meet-drive-title = Įdiegti Luft į diską { $drive }?
setup-confirm-free-title = Įdiegti Luft laisvoje vietoje?
setup-confirm-erase-description = Viskas šiame diske bus ištrinta visam laikui, įskaitant kitas sistemas ir failus.
setup-confirm-install-description = Luft iškart pradės kopijuoti. Kol tai vyksta, galite nustatyti savo paskyrą.
setup-confirm-erase = Ištrinti ir įdiegti
setup-confirm-install = Įdiegti

## Making room next to Windows

setup-alongside-hint = Vilkite, kad padalytumėte diską { $drive } tarp Windows ir Luft. Windows išlaiko visus savo failus ir šiek tiek vietos augti.
setup-windows-bitlocker = Windows šį diską laiko užrakintą su BitLocker, todėl Luft negali jame atlaisvinti vietos. Sistemoje Windows išjunkite įrenginio šifravimą arba sumažinkite diską per Disko tvarkymą ir pasirinkite laisvą vietą skiltyje Pasirinktinai.
setup-windows-hibernated = Windows užmigdyta arba išjungta naudojant spartųjį paleidimą, todėl jos disko negalima saugiai keisti. Paleiskite Windows, laikydami Shift pasirinkite Išjungti ir vėl paleiskite Luft.
setup-windows-dirty = Pirmiausia reikia greitai patikrinti Windows diską. Paleiskite Windows, vieną kartą paleiskite ją iš naujo ir vėl paleiskite Luft.
setup-windows-full = Windows reikia beveik viso savo disko. Sistemoje Windows atlaisvinkite maždaug { $size } ir vėl paleiskite Luft.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Tai, ką susipakavote sistemoje Windows ({ $size }), bus išpakuota į naująją paskyrą.

## Windows options

setup-windows-fast-startup = Išjungti spartųjį paleidimą sistemoje Windows
setup-windows-fast-startup-description = Tada Windows išsijungia visiškai, todėl garsas, Wi-Fi ir Bluetooth sistemoje Luft pasileidžia iš naujo, o Windows diskas lieka pasiekiamas.
setup-windows-clock = Teisingas laikas abiejose sistemose
setup-windows-bluetooth = Perkelti Bluetooth įrenginius
setup-windows-bluetooth-description = { $count ->
    [one] { $count } sistemoje Windows susietas įrenginys veiks sistemoje Luft jo nesusiejant iš naujo.
    [few] { $count } sistemoje Windows susieti įrenginiai veiks sistemoje Luft jų nesusiejant iš naujo.
    [many] { $count } sistemoje Windows susieto įrenginio veiks sistemoje Luft jų nesusiejant iš naujo.
   *[other] { $count } sistemoje Windows susietų įrenginių veiks sistemoje Luft jų nesusiejant iš naujo.
}

## Choosing a drive

setup-drives-label = Diskai
setup-drives-none = Nėra disko, kurį Luft galėtų naudoti. Prijunkite diską ir patikrinkite dar kartą.
setup-drive-has-systems = Yra { $systems }
setup-drive-empty = Tuščias
setup-drive-partitions = { $count ->
    [one] { $count } skaidinys
    [few] { $count } skaidiniai
    [many] { $count } skaidinio
   *[other] { $count } skaidinių
}

## Custom space

setup-custom-open-disks = Atidaryti Diskus
setup-custom-looking = Tikrinama
setup-custom-look-again = Patikrinti dar kartą
setup-custom-free-label = Laisva vieta
setup-custom-free-space = Laisva vieta: { $size }
setup-custom-on-drive = Diske { $drive }
setup-custom-none = Programoje Diskai atlaisvinkite bent { $size } vietos ir patikrinkite dar kartą. Sistema Luft bus įdiegta į laisvą vietą.

## Connecting to the internet

setup-network-title = Prisijunkite prie interneto
setup-network-unavailable = Tinklai šiuo metu nepasiekiami. Prisijungti galėsite vėliau iš skydelio.
setup-network-looking = Ieškoma tinklų
setup-network-cable = Prijungta kabeliu
setup-network-show-all = Rodyti visus tinklus
setup-network-skip = Praleisti
setup-network-failed = Nepavyko prisijungti
setup-network-wrong-password = Neteisingas slaptažodis
setup-network-connected = Prisijungta
setup-network-connecting = Jungiamasi
setup-network-saved = Įrašytas
setup-network-password = Slaptažodis
setup-network-join = Prisijungti

## Account

setup-account-title = Kas naudosis šiuo kompiuteriu?
setup-account-full-name = Jūsų vardas
setup-account-full-name-example = Jonas Jonaitis
setup-account-user-name = Naudotojo vardas
setup-account-password = Slaptažodis
setup-account-repeat = Pakartokite
setup-account-user-name-invalid = Naudokite mažąsias raides, skaičius, - ir _
setup-account-full-name-invalid = Nenaudokite kablelių ir dvitaškių
setup-account-mismatch = Slaptažodžiai nesutampa

## Installing

setup-finishing-failed-title = Nepavyko įdiegti sistemos Luft
setup-finishing-failed-stick = Kompiuteris vis dar pasileidžia taip pat kaip anksčiau. Galite toliau naudoti Luft iš USB atmintuko arba paleisti iš naujo ir bandyti dar kartą.
setup-finishing-failed-trying = Kompiuteris vis dar pasileidžia taip pat kaip anksčiau. Galite toliau naudoti Luft taip, kaip dabar, arba paleisti iš naujo ir bandyti dar kartą.
setup-finishing-use-stick = Naudoti Luft iš atmintuko
setup-finishing-keep-trying = Toliau bandyti Luft
setup-finishing-installed-title = Sistema Luft įdiegta
setup-finishing-restart = Paleiskite iš naujo, kad pradėtumėte naudotis.
setup-finishing-description = Sistema Luft kopijuojama į jūsų kompiuterį. Tai užtruks kelias minutes.
setup-finishing-plug-in = Kol baigsis, laikykite kompiuterį prijungtą prie maitinimo.
setup-stage-idle = Ruošiamasi
setup-stage-preparing = Atlaisvinama vieta sistemai Luft
setup-stage-copying = Kopijuojama sistema Luft
setup-stage-waiting = Baigiama
setup-stage-configuring = Nustatoma jūsų paskyra
setup-stage-finished = Atlikta

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Gaunamas kodas

## Encryption

setup-protect-keep-safe = Laikykite šį atkūrimo raktą saugioje vietoje, ne šalia kompiuterio. Jo prireiks, jei kompiuteris kada nors negalės atsirakinti pats.

## Fingerprint

setup-fingerprint-title = Prisijungimas pirštu
setup-fingerprint-description = Atrakinkite Luft palietę pirštu, užuot rinkę slaptažodį. Daugiau pirštų galėsite pridėti vėliau Nustatymuose.
setup-fingerprint-which = Kurį pirštą?
setup-fingerprint-another = Pridėti kitą pirštą?
setup-fingerprint-finger = Pirštas
setup-fingerprint-no-reader = Piršto atspaudų skaitytuvas neatsako. Piršto atspaudą galėsite pridėti vėliau Nustatymuose.
setup-fingerprint-add = Pridėti piršto atspaudą
setup-fingerprint-choose-another = Pasirinkti kitą pirštą

## Done

setup-ready-title = Viskas paruošta
setup-ready-done = Jūsų darbalaukis paruoštas. Smagaus darbo su Luft.
setup-ready-start = Pradėti naudoti Luft
