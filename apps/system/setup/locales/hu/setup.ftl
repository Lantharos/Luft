## Buttons used across steps

setup-continue = Tovább
setup-back = Vissza
setup-cancel = Mégse
setup-not-now = Most nem
setup-try-again = Újra
setup-restart = Újraindítás
setup-restart-now = Újraindítás most
setup-restart-later = Újraindítás később
setup-saving = Mentés

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Luft telepítése
setup-installing-progress = Telepítés: { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Keresés
setup-picker-no-match = Nincs találat

## Welcome step: language, keyboard and time zone

setup-region-title = Üdvözli a Luft
setup-region-language = Nyelv
setup-region-keyboard = Billentyűzet
setup-region-time-zone = Időzóna
setup-region-intro-guessed-computer = Kezdjük a beállítást. Ezeket a számítógép alapján töltöttük ki, módosítsa, ami nem stimmel.
setup-region-intro-guessed = Kezdjük a beállítást. Néhány beállítást előre kitöltöttünk: { $guesses }. Módosítsa, ami nem stimmel.
setup-region-guess-from-computer = { $fields } (a számítógép alapján)
setup-region-guess-from-network = { $fields } (a hálózat alapján)
setup-region-field-language = nyelv
setup-region-field-keyboard = billentyűzet
setup-region-field-time-zone = időzóna

## Where Luft goes

setup-destination-choose-title = Hová kerüljön a Luft?
setup-destination-choose-description = Válassza ki, hogyan kerüljön a Luft erre a számítógépre. Semmi sem változik, amíg jóvá nem hagyja.
setup-destination-alongside-title = Hely a Windows mellett
setup-destination-alongside-description = A Windows kisebb lesz, hogy helyet adjon a Luftnak. A Windowsban lévő fájljai változatlanok maradnak.
setup-destination-whole-title = Lemez kiválasztása
setup-destination-whole-description = A Luft a teljes lemezt használja. Minden törlődik róla.
setup-destination-custom-title = Hely kiválasztása a Luft számára
setup-destination-custom-description = A Lemezek alkalmazásban saját maga rendezheti el a lemezeit.
setup-destination-meet-title = A Windows mellett
setup-destination-meet-description = A Meet Luft már elkészítette ezt a helyet, így a Windows teljesen változatlan marad.
setup-destination-meet-drive-title = Lemez: { $drive }
setup-destination-meet-drive-description = A Meet Luft már elkészítette ezt a helyet egy másik lemezen, és a Luft onnan indul, saját indítófájlokkal.
setup-destination-looking = Lemezek vizsgálata

setup-destination-meet-choice = A Windows mellett
setup-destination-meet-choice-description = A Meet Luft által a Windows mellett létrehozott hely használata ({ $size }).
setup-destination-meet-drive-choice = Lemez: { $drive }
setup-destination-meet-drive-choice-description = A Meet Luft által létrehozott hely használata ({ $size }) ezen a lemezen: { $drive }.
setup-destination-alongside-choice = { $windows } mellett
setup-destination-alongside-choice-description = A Windows és a fájljai megmaradnak, a Luft pedig megkapja a lemez egy részét.
setup-destination-whole-choice = Teljes lemez használata
setup-destination-whole-choice-description = Egy lemez törlése és teljes átadása a Luftnak.
setup-destination-try-choice = Luft kipróbálása
setup-destination-custom-choice = Egyéni
setup-destination-custom-choice-description = Partíciók elrendezése saját kezűleg a Lemezek alkalmazásban.

setup-destination-more-options = További lehetőségek
setup-destination-starting = Indítás
setup-destination-install = Luft telepítése

## Confirming where Luft goes

setup-confirm-erase-title = Törli ezt a lemezt: { $drive }?
setup-confirm-shrink-title = Zsugorítja a Windowst { $size } méretűre?
setup-confirm-meet-title = Telepíti a Luftot a Windows mellé?
setup-confirm-meet-drive-title = Telepíti a Luftot erre a lemezre: { $drive }?
setup-confirm-free-title = Telepíti a Luftot a szabad helyre?
setup-confirm-erase-description = A lemezen minden véglegesen törlődik, a többi rendszert és fájlt is beleértve.
setup-confirm-install-description = A Luft azonnal elkezdi a másolást. Közben beállíthatja a fiókját.
setup-confirm-erase = Törlés és telepítés
setup-confirm-install = Telepítés

## Making room next to Windows

setup-alongside-hint = Húzással ossza el a lemezt a Windows és a Luft között: { $drive }. A Windows minden fájlja megmarad, és marad helye a bővülésre is.
setup-windows-bitlocker = A Windows BitLockerrel zárolja ezt a lemezt, ezért a Luft nem tud helyet csinálni rajta. Kapcsolja ki az eszköztitkosítást a Windowsban, vagy zsugorítsa a lemezt a Lemezkezelésben, és az Egyéni lehetőségnél válassza a szabad helyet.
setup-windows-hibernated = A Windows alvó állapotban van, vagy gyors rendszerindítással állt le, ezért a lemeze nem módosítható biztonságosan. Indítsa el a Windowst, a Leállítás kiválasztásakor tartsa lenyomva a Shift billentyűt, majd indítsa el újra a Luftot.
setup-windows-dirty = A Windows lemezét előbb gyorsan ellenőrizni kell. Indítsa el a Windowst, indítsa újra egyszer, majd indítsa el újra a Luftot.
setup-windows-full = A Windowsnak szinte a teljes lemezére szüksége van. Szabadítson fel körülbelül { $size } helyet a Windowsban, majd indítsa el újra a Luftot.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = A Windowsban becsomagolt dolgai ({ $size }) az új fiókjába kerülnek kicsomagolva.

## Windows options

setup-windows-fast-startup = Gyors rendszerindítás kikapcsolása a Windowsban
setup-windows-fast-startup-description = Így a Windows teljesen leáll, ezért a hang, a Wi-Fi és a Bluetooth tisztán indul a Luftban, a Windows lemeze pedig hozzáférhető marad.
setup-windows-clock = Pontos óra mindkét rendszerben
setup-windows-bluetooth = Bluetooth-eszközök átvétele
setup-windows-bluetooth-description = { $count ->
    [one] { $count } Windowsban párosított eszköz újrapárosítás nélkül működik majd a Luftban.
   *[other] { $count } Windowsban párosított eszköz újrapárosítás nélkül működik majd a Luftban.
}

## Choosing a drive

setup-drives-label = Lemezek
setup-drives-none = Nincs olyan lemez, amelyet a Luft használhatna. Csatlakoztasson egyet, és nézze meg újra.
setup-drive-has-systems = Rajta van: { $systems }
setup-drive-empty = Üres
setup-drive-partitions = { $count ->
    [one] { $count } partíció van rajta
   *[other] { $count } partíció van rajta
}

## Custom space

setup-custom-open-disks = Lemezek megnyitása
setup-custom-looking = Keresés
setup-custom-look-again = Újrakeresés
setup-custom-free-label = Szabad hely
setup-custom-free-space = { $size } szabad hely
setup-custom-on-drive = Lemez: { $drive }
setup-custom-none = A Lemezek alkalmazásban hozzon létre legalább { $size } szabad helyet, majd nézze meg újra. A Luft a szabadon hagyott helyre kerül.

## Connecting to the internet

setup-network-title = Csatlakozás az internethez
setup-network-unavailable = A hálózatok most nem érhetők el. Később a tálcáról csatlakozhat.
setup-network-looking = Hálózatok keresése
setup-network-cable = Kábellel csatlakozva
setup-network-show-all = Összes hálózat megjelenítése
setup-network-skip = Kihagyás
setup-network-failed = Nem sikerült csatlakozni
setup-network-wrong-password = Hibás jelszó
setup-network-connected = Csatlakozva
setup-network-connecting = Csatlakozás
setup-network-saved = Mentve
setup-network-password = Jelszó
setup-network-join = Csatlakozás

## Account

setup-account-title = Ki használja ezt a számítógépet?
setup-account-full-name = Teljes név
setup-account-full-name-example = Neumann János
setup-account-user-name = Felhasználónév
setup-account-password = Jelszó
setup-account-repeat = Jelszó még egyszer
setup-account-user-name-invalid = Csak kisbetűket, számokat, - és _ jelet használjon
setup-account-full-name-invalid = Ne használjon vesszőt és kettőspontot
setup-account-mismatch = A jelszavak nem egyeznek

## Installing

setup-finishing-failed-title = A Luft telepítése nem sikerült
setup-finishing-failed-stick = A számítógép továbbra is ugyanúgy indul, mint korábban. A Luftot tovább használhatja a pendrive-ról, vagy újraindíthatja a számítógépet, és újra megpróbálhatja.
setup-finishing-failed-trying = A számítógép továbbra is ugyanúgy indul, mint korábban. A Luftot tovább használhatja a mostani formájában, vagy újraindíthatja a számítógépet, és újra megpróbálhatja.
setup-finishing-use-stick = Luft használata a pendrive-ról
setup-finishing-keep-trying = Luft további kipróbálása
setup-finishing-installed-title = A Luft telepítése kész
setup-finishing-restart = A használatához indítsa újra a számítógépet.
setup-finishing-description = A Luft másolása folyamatban van. Ez néhány percig tart.
setup-finishing-plug-in = Amíg el nem készül, tartsa a számítógépet töltőn.
setup-stage-idle = Előkészítés
setup-stage-preparing = Hely készítése a Luft számára
setup-stage-copying = Luft másolása
setup-stage-waiting = Befejezés
setup-stage-configuring = Fiók beállítása
setup-stage-finished = Kész

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Kód lekérése

## Encryption

setup-protect-keep-safe = Tartsa ezt a helyreállítási kulcsot biztonságos helyen, a számítógéptől távol. Akkor lesz rá szüksége, ha a számítógép egyszer nem tudja magától feloldani a titkosítást.

## Fingerprint

setup-fingerprint-title = Bejelentkezés ujjlenyomattal
setup-fingerprint-description = Jelszó beírása helyett egy érintéssel oldhatja fel a Luftot. Később a Beállításokban további ujjakat is hozzáadhat.
setup-fingerprint-which = Melyik ujj?
setup-fingerprint-another = Hozzáad egy másik ujjat?
setup-fingerprint-finger = Ujj
setup-fingerprint-no-reader = Az ujjlenyomat-olvasó nem válaszol. Ujjlenyomatot később a Beállításokban is hozzáadhat.
setup-fingerprint-add = Ujjlenyomat hozzáadása
setup-fingerprint-choose-another = Másik ujj kiválasztása

## Done

setup-ready-title = Minden kész
setup-ready-done = Az asztal készen áll. Jó szórakozást a Lufttal.
setup-ready-start = Kezdés
