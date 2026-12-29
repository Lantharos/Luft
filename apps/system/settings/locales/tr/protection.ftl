## Shared buttons

settings-protection-cancel = İptal
settings-protection-close = Kapat
settings-protection-restart = Yeniden başlat
settings-protection-remove = Kaldır
settings-protection-turn-on = Aç
settings-protection-set-up = Kur

## Privacy: screen lock

settings-privacy-screen-lock = Ekran kilidi
settings-privacy-screen-off = Ekranın kapanması
settings-privacy-screen-off-never = Hiçbir zaman
settings-privacy-lock-when-off = Ekran kapanınca kilitle
settings-privacy-lock-after = Kilitleme süresi
settings-privacy-lock-after-hint = Ekran kapandıktan sonra ne kadar beklenecek
settings-privacy-lock-immediately = Hemen

## Privacy: location, camera and microphone

settings-privacy-app-access = Uygulama erişimi
settings-privacy-location-services = Konum hizmetleri
settings-privacy-location-services-hint = Uygulamaların haritalar, hava durumu ve saat dilimleri için konumunuzu bulmasını sağlar
settings-privacy-camera-allow = Uygulamaların kamerayı kullanmasına izin ver
settings-privacy-microphone-allow = Uygulamaların mikrofonu kullanmasına izin ver

## Privacy: file history

settings-privacy-file-history = Dosya geçmişi
settings-privacy-remember-files = Son kullanılan dosyaları hatırla
settings-privacy-keep-history = Geçmişin tutulma süresi
settings-privacy-keep-forever = Süresiz
settings-privacy-clear-history = Geçmişi temizle
settings-privacy-clear = Temizle
settings-privacy-clear-title = Dosya geçmişi temizlensin mi?
settings-privacy-clear-description = Uygulamalar son açtığınız dosyaları artık göstermez. Dosyalar oldukları yerde kalır.

## Privacy: trash and temporary files

settings-privacy-cleanup = Çöp kutusu ve geçici dosyalar
settings-privacy-empty-trash = Çöp kutusunu otomatik olarak boşalt
settings-privacy-delete-temp = Geçici dosyaları otomatik olarak sil
settings-privacy-delete-temp-hint = Geçici klasörlerdeki, son zamanlarda hiçbir şeyin kullanmadığı dosyalarınız
settings-privacy-delete-after = Silme süresi

## Security: summary at the top of the page

settings-security-protections = Korumalar
settings-security-protected = Cihazınız korunuyor
settings-security-could-be-safer = Cihazınız daha güvenli olabilir
settings-security-not-encrypted-description = Diski şifrelenmemiş, bu yüzden onu çıkaran herkes dosyalarınızı okuyabilir.
settings-security-firmware-ready-description = Donanımınız için üretici yazılımı güncellemeleri Güncellemeler sayfasında hazır.
settings-security-encrypted-secure-boot = Diskiniz şifreli ve Secure Boot bilgisayarın nasıl başladığını denetliyor.
settings-security-encrypted = Diskiniz şifreli.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Bu bilgisayarı yalnızca güvenilir yazılımlar başlatabilir
settings-security-chip = Güvenlik çipi
settings-security-chip-description = Anahtarları güvende tutar ve bilgisayarın nasıl başladığını denetler
settings-firmware-updates-ready = Üretici yazılımı güncellemeleri hazır
settings-firmware-updates-count = { $count ->
    [one] Güncellemeler sayfasında donanımınız için { $count } güncelleme var
   *[other] Güncellemeler sayfasında donanımınız için { $count } güncelleme var
}

## Security: signed startup

settings-security-signed-startup = İmzalı başlatma
settings-security-signed-startup-on = Önyükleme menüsü ve sistem bu bilgisayar için imzalandı
settings-security-signed-startup-purpose = Bilgisayarın yalnızca onun için imzalanmış yazılımlarla başlamasına izin verir
settings-security-signed-startup-restart = Yeniden başlattıktan sonra kullanılmaya başlar
settings-security-try-again = Yeniden dene

## Security: games with anti-cheat

settings-security-anti-cheat = Hile önleyicili oyunlar
settings-security-anti-cheat-ready = Hile önleyicili oyunlara hazır
settings-security-anti-cheat-removing = Yeniden başlattığınızda diğer anahtarları mavi ekranda kaldırın
settings-security-anti-cheat-luft-key = Epic’in Luft’un anahtarını listesine eklemesi gerekiyor
settings-security-anti-cheat-ready-description = Oyunlar bu bilgisayarın nasıl başladığını denetleyebilir

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Yeniden başlattığınızda anahtarları kaldırın
settings-security-key-steps-remove-description = Yeniden başlattıktan sonra mavi bir ekran anahtarların kaldırılmasını sorar. Bu ekran yalnızca 10 saniye bekler, bu yüzden görünür görünmez herhangi bir tuşa basın.
settings-security-key-enter = Enter
settings-security-key-code = Kod { $code }
settings-security-key-steps-remove-missed = Kaçırırsanız bilgisayarınız her zamanki gibi başlar ve burada yeniden deneyebilirsiniz.
settings-security-later = Daha sonra
settings-security-restart-now = Şimdi yeniden başlat

## Security: hardware security level

settings-security-hardware = Donanım güvenliği
settings-security-hardware-level-0 = Donanımınızda olabilecek korumaların çok azı var
settings-security-hardware-level-1 = Donanımınızda temel korumalar var
settings-security-hardware-level-2 = Donanımınızda önemli korumalar var
settings-security-hardware-level-3 = Donanımınız iyi korunuyor
settings-security-hardware-level-4 = Donanımınız çalışırken kendini koruyor
settings-security-hardware-level-5 = Donanımınız kendini koruyor ve bunu kanıtlayabiliyor
settings-security-hardware-description = { $summary }, düzey { $level }/{ $highest }.
settings-security-hardware-next = Bir sonraki düzey için
settings-security-hardware-highest = Bu, ulaşılabilecek en yüksek düzey.
settings-security-hardware-inactive = Şu anda etkin değil
settings-security-hardware-fix-maker = { $count ->
    [one] Bunu yalnızca bilgisayarınızın üreticisi, genellikle bir üretici yazılımı güncellemesiyle ekleyebilir:
   *[other] Bunları yalnızca bilgisayarınızın üreticisi, genellikle bir üretici yazılımı güncellemesiyle ekleyebilir:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Bu, bilgisayarınızın üretici yazılımı ayarlarından açılabilir:
   *[other] Bunlar, bilgisayarınızın üretici yazılımı ayarlarından açılabilir:
}
settings-security-hardware-fix-system = { $count ->
    [one] Bu, sistemin nasıl kurulduğuna bağlıdır:
   *[other] Bunlar, sistemin nasıl kurulduğuna bağlıdır:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Bu koruma bu bilgisayarda yok:
   *[other] Bu korumalar bu bilgisayarda yok:
}

## Device encryption

settings-encryption = Cihaz şifreleme
settings-encryption-not-encrypted = Kapalı
settings-encryption-starts-differently = Bu bilgisayar artık farklı başlıyor

## Device encryption: other drives

settings-encryption-drives = Diğer sürücüler
settings-encryption-drives-hint = Diğer sürücüleri ve USB bellekleri Diskler’de şifreleyin
settings-encryption-drive-encrypting = Bir sürücü şifreleniyor, { $percent } tamamlandı
settings-encryption-drive-encrypting-paused = Bir sürücü şifreleniyor, { $percent } noktasında duraklatıldı
settings-encryption-drive-decrypting = Bir sürücünün şifresi çözülüyor, { $percent } tamamlandı
settings-encryption-drive-decrypting-paused = Bir sürücünün şifresi çözülüyor, { $percent } noktasında duraklatıldı
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } şifreli sürücü bu bilgisayarla birlikte açılır
   *[other] { $count } şifreli sürücü bu bilgisayarla birlikte açılır
}

## Passwords and keys (the keyring)

settings-passwords-title = Parolalar ve anahtarlar
settings-passwords-not-running = Anahtarlığınız çalışmıyor
settings-passwords-locked = Kilitli
settings-passwords-contents = { $count ->
    [0] Henüz kayıtlı bir şey yok
    [one] { $count } parola ya da anahtar
   *[other] { $count } parola ve anahtar
}
settings-passwords-protected-chip = Parolanız ve güvenlik çipiyle korunuyor
settings-passwords-protected = Parolanızla korunuyor
settings-passwords-unlock = Kilidi aç
settings-passwords-lock = Kilitle
settings-passwords-seal-title = Güvenlik çipiyle mühürle
settings-passwords-seal-description = Kopyaları başka bir bilgisayarda açılamaz
settings-passwords-seal = Mühürle
settings-passwords-fingerprint-on = Parmak izinizle açılır
settings-passwords-fingerprint-on-description = Parmak izinizle oturum açtığınızda parolalarınızın da kilidi açılır
settings-passwords-fingerprint = Parmak izinizle kilidi açın
settings-passwords-fingerprint-description = Önce Kullanıcılar sayfasında bir parmak izi ekleyin
settings-passwords-pin = Parmak izinden sonra PIN iste
settings-passwords-pin-locked = Bunu değiştirmek için anahtarlığınızın kilidini açın
settings-passwords-pin-description = Böylece yalnızca parmak iziyle kilit açılamaz
settings-passwords-lock-with-screen = Ekranla birlikte kilitle
settings-passwords-apps = Uygulama oturumları ve etkinliği
settings-passwords-apps-locked = Görmek için anahtarlığınızın kilidini açın
settings-passwords-apps-description = Uygulamaların burada sakladıkları ve bunları ne zaman kullandıkları
settings-passwords-apps-allowed = Parolalarınızı kullanabilecek uygulamalar
settings-passwords-apps-allowed-hint = Uygulamalar sayfasından ayarlanır

## Passwords and keys: apps with access

settings-passwords-stores = Uygulama oturumları
settings-passwords-stores-count = { $count ->
    [one] { $count } kayıtlı oturum
   *[other] { $count } kayıtlı oturum
}
settings-passwords-forget = Unut
settings-passwords-forget-title = { $app } uygulamasının kaydettikleri unutulsun mu?
settings-passwords-forget-description = { $app } uygulaması burada sakladığı oturum bilgilerini kaybeder, bu yüzden yeniden oturum açmanız gerekebilir.

## Passwords and keys: recent access

settings-passwords-history = Son erişimler
settings-passwords-history-read = { $app } uygulaması “{ $item }” öğesini kullandı
settings-passwords-history-read-unnamed = { $app } uygulaması kayıtlı bir parolayı kullandı
settings-passwords-history-saved = { $app } uygulaması “{ $item }” öğesini kaydetti
settings-passwords-history-saved-unnamed = { $app } uygulaması bir parola kaydetti
settings-passwords-history-deleted = { $app } uygulaması “{ $item }” öğesini sildi
settings-passwords-history-deleted-unnamed = { $app } uygulaması kayıtlı bir parolayı sildi
settings-passwords-history-denied = { $app } uygulamasının “{ $item }” öğesini kullanmasına izin verilmedi
settings-passwords-history-denied-unnamed = { $app } uygulamasının kayıtlı bir parolayı kullanmasına izin verilmedi
settings-passwords-history-signed = { $app } uygulaması “{ $item }” ile imzaladı
settings-passwords-history-signed-unnamed = { $app } uygulaması kayıtlı bir parolayla imzaladı
settings-passwords-history-clear = Geçmişi temizle
settings-passwords-history-clear-button = Temizle
settings-passwords-history-clear-title = Son erişimler temizlensin mi?
settings-passwords-history-clear-confirm = Anahtarlığınızı hangi uygulamaların ne zaman kullandığını gösteren liste silinir. Kayıtlı parolalarınız ve anahtarlarınız olduğu gibi kalır.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH anahtarları
settings-passwords-ssh-unnamed = Adsız anahtar
settings-passwords-ssh-in-chip = Güvenlik çipinde saklanıyor
settings-passwords-ssh-added = Eklenme: { $when }
settings-passwords-ssh-confirm = Her kullanımdan önce sor
settings-passwords-ssh-confirm-label = Her kullanımdan önce sor: { $name }
settings-passwords-ssh-add-row = Anahtar ekle
settings-passwords-ssh-remove-title = “{ $name }” kaldırılsın mı?
settings-passwords-ssh-remove-chip = Bu anahtar yalnızca bu bilgisayarın güvenlik çipinde bulunduğu için kalıcı olarak silinir. Yalnızca bu anahtarı kabul eden sunuculara artık onunla giremezsiniz.
settings-passwords-ssh-remove-description = Yalnızca bu anahtarı kabul eden sunuculara artık onunla giremezsiniz. Bu işlem geri alınamaz.
settings-passwords-ssh-add-title = SSH anahtarı ekle
settings-passwords-ssh-add-description = Bu bilgisayarda yeni bir anahtar oluşturulur. Genel anahtarını oturum açmak istediğiniz sunuculara kopyalayın.
settings-passwords-ssh-name = Ad
settings-passwords-ssh-name-placeholder = Örneğin, iş dizüstü bilgisayarı
settings-passwords-ssh-chip = Güvenlik çipinde sakla
settings-passwords-ssh-chip-description = Bu bilgisayardan hiçbir zaman kopyalanamaz, siz bile kopyalayamazsınız
settings-passwords-ssh-chip-unsupported = Bu bilgisayarın güvenlik çipi SSH anahtarlarını saklayamıyor
settings-passwords-ssh-add = Anahtar ekle
