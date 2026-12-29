## Buttons used across steps

setup-continue = Devam
setup-back = Geri
setup-cancel = İptal
setup-not-now = Şimdi değil
setup-try-again = Yeniden dene
setup-restart = Yeniden başlat
setup-restart-now = Şimdi yeniden başlat
setup-restart-later = Daha sonra yeniden başlat
setup-saving = Kaydediliyor

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Luft yükleniyor
setup-installing-progress = Yükleniyor, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Ara
setup-picker-no-match = Eşleşen bir şey yok

## Welcome step: language, keyboard and time zone

setup-region-title = Luft’a hoş geldiniz
setup-region-language = Dil
setup-region-keyboard = Klavye
setup-region-time-zone = Saat dilimi
setup-region-intro-guessed-computer = Luft’u kuralım. Bunları bilgisayarınıza göre tahmin ettik, yanlış olanı değiştirin.
setup-region-intro-guessed = Luft’u kuralım. Bazı seçimleri tahmin ettik: { $guesses }. Yanlış olanı değiştirin.
setup-region-guess-from-computer = { $fields } bilgisayarınıza göre
setup-region-guess-from-network = { $fields } ağınıza göre
setup-region-field-language = dil
setup-region-field-keyboard = klavye
setup-region-field-time-zone = saat dilimi

## Where Luft goes

setup-destination-choose-title = Luft nereye yüklensin?
setup-destination-choose-description = Luft’un bu bilgisayara nasıl yerleşeceğini seçin. Siz onaylayana kadar hiçbir şey değişmez.
setup-destination-alongside-title = Windows’un yanında yer açın
setup-destination-alongside-description = Luft’a yer açmak için Windows küçülür. Windows’taki dosyalarınız olduğu gibi kalır.
setup-destination-whole-title = Bir disk seçin
setup-destination-whole-description = Luft diskin tamamını kullanır. Diskteki her şey silinir.
setup-destination-custom-title = Luft için alan seçin
setup-destination-custom-description = Sürücülerinizi Diskler’de istediğiniz gibi düzenleyin.
setup-destination-meet-title = Windows’un yanında
setup-destination-meet-description = Meet Luft bu yeri zaten açtı, Windows olduğu gibi kalır.
setup-destination-meet-drive-title = { $drive } üzerinde
setup-destination-meet-drive-description = Meet Luft bu yeri başka bir diskte zaten açtı, Luft da oradan kendi başlangıç dosyalarıyla başlar.
setup-destination-looking = Diskleriniz inceleniyor

setup-destination-meet-choice = Windows’un yanında
setup-destination-meet-choice-description = Meet Luft’un Windows’un yanında açtığı { $size } alanı kullanın.
setup-destination-meet-drive-choice = { $drive } üzerinde
setup-destination-meet-drive-choice-description = Meet Luft’un { $drive } diskinde açtığı { $size } alanı kullanın.
setup-destination-alongside-choice = { $windows } ile yan yana
setup-destination-alongside-choice-description = Windows’u ve dosyalarını koruyun, diskinin bir bölümünü Luft’a verin.
setup-destination-whole-choice = Diskin tamamını kullan
setup-destination-whole-choice-description = Bir diski silin ve tamamını Luft’a verin.
setup-destination-try-choice = Luft’u yalnızca dene
setup-destination-custom-choice = Özel
setup-destination-custom-choice-description = Bölümleri Diskler’de kendiniz düzenleyin.

setup-destination-more-options = Diğer seçenekler
setup-destination-starting = Başlatılıyor
setup-destination-install = Luft’u yükle

## Confirming where Luft goes

setup-confirm-erase-title = { $drive } diski silinsin mi?
setup-confirm-shrink-title = Windows { $size } boyutuna küçültülsün mü?
setup-confirm-meet-title = Luft, Windows’un yanına yüklensin mi?
setup-confirm-meet-drive-title = Luft, { $drive } diskine yüklensin mi?
setup-confirm-free-title = Luft boş alana yüklensin mi?
setup-confirm-erase-description = Bu diskteki her şey, diğer sistemler ve dosyalar da dahil olmak üzere kalıcı olarak silinir.
setup-confirm-install-description = Luft kopyalamaya hemen başlar. Bu sırada hesabınızı kurabilirsiniz.
setup-confirm-erase = Sil ve yükle
setup-confirm-install = Yükle

## Making room next to Windows

setup-alongside-hint = { $drive } diskini Windows ile Luft arasında paylaştırmak için sürükleyin. Windows tüm dosyalarını ve büyümesi için biraz yer korur.
setup-windows-bitlocker = Windows bu diski BitLocker ile kilitli tutuyor, bu yüzden Luft üzerinde yer açamaz. Windows’ta cihaz şifrelemeyi kapatın ya da diski Disk Yönetimi’nde küçültüp boş alanı Özel altında seçin.
setup-windows-hibernated = Windows uykuda ya da Hızlı başlatma ile kapatılmış, bu yüzden diski güvenle değiştirilemez. Windows’u başlatın, Kapat’ı seçerken Shift tuşunu basılı tutun, ardından Luft’u yeniden başlatın.
setup-windows-dirty = Önce Windows’un diskinin kısa bir denetimden geçmesi gerekiyor. Windows’u başlatın, bir kez yeniden başlatın, ardından Luft’u yeniden başlatın.
setup-windows-full = Windows diskinin neredeyse tamamına ihtiyaç duyuyor. Windows’ta yaklaşık { $size } yer açın, ardından Luft’u yeniden başlatın.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Windows’ta paketledikleriniz ({ $size }) yeni hesabınıza açılır.

## Windows options

setup-windows-fast-startup = Windows’ta Hızlı başlatmayı kapat
setup-windows-fast-startup-description = Böylece Windows tamamen kapanır. Ses, Wi-Fi ve Bluetooth Luft’ta temiz bir şekilde başlar ve Windows’un diski erişilebilir kalır.
setup-windows-clock = Saat iki sistemde de doğru kalsın
setup-windows-bluetooth = Bluetooth cihazlarınızı getirin
setup-windows-bluetooth-description = { $count ->
    [one] Windows’ta eşleştirilmiş { $count } cihaz, yeniden eşleştirmeye gerek kalmadan Luft’ta çalışır.
   *[other] Windows’ta eşleştirilmiş { $count } cihaz, yeniden eşleştirmeye gerek kalmadan Luft’ta çalışır.
}

## Choosing a drive

setup-drives-label = Diskler
setup-drives-none = Luft’un kullanabileceği bir disk yok. Bir disk bağlayıp yeniden bakın.
setup-drive-has-systems = Üzerinde { $systems } var
setup-drive-empty = Boş
setup-drive-partitions = { $count ->
    [one] { $count } bölüm var
   *[other] { $count } bölüm var
}

## Custom space

setup-custom-open-disks = Diskler’i aç
setup-custom-looking = Bakılıyor
setup-custom-look-again = Yeniden bak
setup-custom-free-label = Boş alan
setup-custom-free-space = { $size } boş alan
setup-custom-on-drive = { $drive } üzerinde
setup-custom-none = Diskler’de en az { $size } boş alan açın, ardından yeniden bakın. Luft, boş bıraktığınız alana yüklenir.

## Connecting to the internet

setup-network-title = İnternete bağlanın
setup-network-unavailable = Ağlar şu anda kullanılamıyor. Daha sonra görev çubuğundan bağlanabilirsiniz.
setup-network-looking = Ağlar aranıyor
setup-network-cable = Kabloyla bağlı
setup-network-show-all = Tüm ağları göster
setup-network-skip = Atla
setup-network-failed = Bağlanılamadı
setup-network-wrong-password = Parola yanlış
setup-network-connected = Bağlandı
setup-network-connecting = Bağlanıyor
setup-network-saved = Kayıtlı
setup-network-password = Parola
setup-network-join = Bağlan

## Account

setup-account-title = Bu bilgisayarı kim kullanıyor?
setup-account-full-name = Adınız
setup-account-full-name-example = Cahit Arf
setup-account-user-name = Kullanıcı adı
setup-account-password = Parola
setup-account-repeat = Yeniden yazın
setup-account-user-name-invalid = Küçük harf, rakam, - ve _ kullanın
setup-account-full-name-invalid = Virgül ve iki nokta kullanmayın
setup-account-mismatch = Parolalar eşleşmiyor

## Installing

setup-finishing-failed-title = Luft yüklenemedi
setup-finishing-failed-stick = Bilgisayarınız hâlâ eskisi gibi başlıyor. Luft’u USB bellekten kullanmaya devam edebilir ya da yeniden başlatıp tekrar deneyebilirsiniz.
setup-finishing-failed-trying = Bilgisayarınız hâlâ eskisi gibi başlıyor. Luft’u şimdiki hâliyle kullanmaya devam edebilir ya da yeniden başlatıp tekrar deneyebilirsiniz.
setup-finishing-use-stick = Luft’u USB bellekten kullan
setup-finishing-keep-trying = Luft’u denemeye devam et
setup-finishing-installed-title = Luft yüklendi
setup-finishing-restart = Kullanmaya başlamak için yeniden başlatın.
setup-finishing-description = Luft bilgisayarınıza kopyalanıyor. Bu birkaç dakika sürer.
setup-finishing-plug-in = İşlem bitene kadar bilgisayarınızı prizde tutun.
setup-stage-idle = Hazırlanıyor
setup-stage-preparing = Luft için yer açılıyor
setup-stage-copying = Luft kopyalanıyor
setup-stage-waiting = Son işlemler yapılıyor
setup-stage-configuring = Hesabınız kuruluyor
setup-stage-finished = Bitti

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Kodunuz alınıyor

## Encryption

setup-protect-keep-safe = Bu kurtarma anahtarını bu bilgisayardan uzakta, güvenli bir yerde saklayın. Bilgisayarın kilidi bir gün kendiliğinden açılamazsa anahtara ihtiyacınız olur.

## Fingerprint

setup-fingerprint-title = Parmağınızla oturum açın
setup-fingerprint-description = Parolanızı yazmak yerine tek dokunuşla Luft’un kilidini açın. Daha sonra Ayarlar’dan başka parmaklar ekleyebilirsiniz.
setup-fingerprint-which = Hangi parmak?
setup-fingerprint-another = Başka bir parmak eklensin mi?
setup-fingerprint-finger = Parmak
setup-fingerprint-no-reader = Parmak izi okuyucu yanıt vermiyor. Parmak izini daha sonra Ayarlar’dan ekleyebilirsiniz.
setup-fingerprint-add = Parmak izi ekle
setup-fingerprint-choose-another = Başka bir parmak seç

## Done

setup-ready-title = Her şey hazır
setup-ready-done = Masaüstünüz hazır. Luft’un keyfini çıkarın.
setup-ready-start = Luft’u kullanmaya başla
