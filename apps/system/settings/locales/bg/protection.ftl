## Shared buttons

settings-protection-cancel = Отказ
settings-protection-close = Затвори
settings-protection-restart = Рестартирай
settings-protection-remove = Премахни
settings-protection-turn-on = Включи
settings-protection-set-up = Настрой

## Privacy: screen lock

settings-privacy-screen-lock = Заключване на екрана
settings-privacy-screen-off = Изключване на екрана
settings-privacy-screen-off-never = Никога
settings-privacy-lock-when-off = Заключване на екрана, когато се изключи
settings-privacy-lock-after = Заключване след
settings-privacy-lock-after-hint = Колко време да се изчака, след като екранът се изключи
settings-privacy-lock-immediately = Веднага

## Privacy: location, camera and microphone

settings-privacy-app-access = Достъп на приложенията
settings-privacy-location-services = Услуги за местоположение
settings-privacy-location-services-hint = Позволява на приложенията да определят къде се намирате – за карти, времето и часови зони
settings-privacy-camera-allow = Достъп на приложенията до камерата
settings-privacy-microphone-allow = Достъп на приложенията до микрофона

## Privacy: file history

settings-privacy-file-history = История на файловете
settings-privacy-remember-files = Запомняне на последно използваните файлове
settings-privacy-keep-history = Пазене на историята за
settings-privacy-keep-forever = Завинаги
settings-privacy-clear-history = Изчистване на историята
settings-privacy-clear = Изчисти
settings-privacy-clear-title = Да се изчисти ли историята на файловете?
settings-privacy-clear-description = Приложенията вече няма да показват последно отваряните от вас файлове. Самите файлове остават там, където са.

## Privacy: trash and temporary files

settings-privacy-cleanup = Кошче и временни файлове
settings-privacy-empty-trash = Автоматично изпразване на кошчето
settings-privacy-delete-temp = Автоматично изтриване на временните файлове
settings-privacy-delete-temp-hint = Вашите файлове във временни папки, които не са използвани скоро
settings-privacy-delete-after = Изтриване след

## Security: summary at the top of the page

settings-security-protections = Защити
settings-security-protected = Устройството ви е защитено
settings-security-could-be-safer = Устройството ви може да е по-защитено
settings-security-not-encrypted-description = Дискът му не е шифрован, така че всеки, който го извади, може да чете файловете ви.
settings-security-firmware-ready-description = Актуализациите на фърмуера за хардуера ви са готови в Актуализации.
settings-security-encrypted-secure-boot = Дискът ви е шифрован и Secure Boot проверява как стартира компютърът.
settings-security-encrypted = Дискът ви е шифрован.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Компютърът може да се стартира само от доверен софтуер
settings-security-chip = Чип за сигурност
settings-security-chip-description = Пази ключовете и проверява как е стартирал компютърът
settings-firmware-updates-ready = Има готови актуализации на фърмуера
settings-firmware-updates-count = { $count ->
    [one] { $count } актуализация за хардуера ви в Актуализации
   *[other] { $count } актуализации за хардуера ви в Актуализации
}

## Security: signed startup

settings-security-signed-startup = Подписано стартиране
settings-security-signed-startup-on = Менюто за стартиране и системата са подписани за този компютър
settings-security-signed-startup-purpose = Компютърът стартира само софтуер, подписан за него
settings-security-signed-startup-restart = Започва да се използва след рестартиране
settings-security-try-again = Опитай отново

## Security: games with anti-cheat

settings-security-anti-cheat = Игри със защита срещу измами
settings-security-anti-cheat-ready = Готово за игри със защита срещу измами
settings-security-anti-cheat-removing = Премахнете другите ключове на синия екран при рестартиране
settings-security-anti-cheat-luft-key = Epic все още трябва да добави ключа на Luft в списъка си
settings-security-anti-cheat-ready-description = Игрите могат да проверят как е стартирал компютърът

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Премахнете ключовете при рестартиране
settings-security-key-steps-remove-description = След рестартиране син екран ще ви попита за премахване на ключове. Той чака само 10 секунди, затова натиснете произволен клавиш веднага щом се появи.
settings-security-key-enter = Enter
settings-security-key-code = Код { $code }
settings-security-key-steps-remove-missed = Ако го пропуснете, компютърът стартира както обикновено и можете да опитате отново оттук.
settings-security-later = По-късно
settings-security-restart-now = Рестартирай сега

## Security: hardware security level

settings-security-hardware = Хардуерна сигурност
settings-security-hardware-level-0 = Хардуерът ви има малко от възможните защити
settings-security-hardware-level-1 = Хардуерът ви има основните защити
settings-security-hardware-level-2 = Хардуерът ви има важните защити
settings-security-hardware-level-3 = Хардуерът ви е добре защитен
settings-security-hardware-level-4 = Хардуерът ви се пази сам, докато работи
settings-security-hardware-level-5 = Хардуерът ви се пази сам и може да го докаже
settings-security-hardware-description = { $summary }, ниво { $level } от { $highest }.
settings-security-hardware-next = За следващото ниво
settings-security-hardware-highest = Това е най-високото възможно ниво.
settings-security-hardware-inactive = В момента не са активни
settings-security-hardware-fix-maker = { $count ->
    [one] Само производителят на компютъра може да добави това, обикновено с актуализация на фърмуера:
   *[other] Само производителят на компютъра може да добави тези, обикновено с актуализация на фърмуера:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Това може да се включи в настройките на фърмуера на компютъра:
   *[other] Тези могат да се включат в настройките на фърмуера на компютъра:
}
settings-security-hardware-fix-system = { $count ->
    [one] Това зависи от това как е настроена системата:
   *[other] Тези зависят от това как е настроена системата:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Това не е налично на този компютър:
   *[other] Тези не са налични на този компютър:
}

## Device encryption

settings-encryption = Шифроване на устройството
settings-encryption-not-encrypted = Изключено
settings-encryption-starts-differently = Компютърът вече стартира по различен начин

## Device encryption: other drives

settings-encryption-drives = Други дискове
settings-encryption-drives-hint = Шифровайте други дискове и USB флашки в Дискове
settings-encryption-drive-encrypting = Шифроване на диск, готово: { $percent }
settings-encryption-drive-encrypting-paused = Шифроване на диск, на пауза при { $percent }
settings-encryption-drive-decrypting = Дешифроване на диск, готово: { $percent }
settings-encryption-drive-decrypting-paused = Дешифроване на диск, на пауза при { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } шифрован диск се отключва с този компютър
   *[other] { $count } шифровани диска се отключват с този компютър
}

## Passwords and keys (the keyring)

settings-passwords-title = Пароли и ключове
settings-passwords-not-running = Ключодържателят не работи
settings-passwords-locked = Заключен
settings-passwords-contents = { $count ->
    [0] Още няма нищо запазено
    [one] { $count } парола или ключ
   *[other] { $count } пароли и ключове
}
settings-passwords-protected-chip = Защитен с паролата ви и чипа за сигурност
settings-passwords-protected = Защитен с паролата ви
settings-passwords-unlock = Отключи
settings-passwords-lock = Заключи
settings-passwords-seal-title = Запечатване с чипа за сигурност
settings-passwords-seal-description = Копията им не могат да се отворят на друг компютър
settings-passwords-seal = Запечатай
settings-passwords-fingerprint-on = Отключва се с пръстовия ви отпечатък
settings-passwords-fingerprint-on-description = Входът с него отключва и паролите ви
settings-passwords-fingerprint = Отключване с пръстов отпечатък
settings-passwords-fingerprint-description = Първо добавете пръстов отпечатък в Потребители
settings-passwords-pin = Искане на ПИН след отпечатъка
settings-passwords-pin-locked = Отключете ключодържателя, за да промените това
settings-passwords-pin-description = За да не може само отпечатък да ги отключи
settings-passwords-lock-with-screen = Заключване заедно с екрана
settings-passwords-apps = Данни за вход и активност на приложенията
settings-passwords-apps-locked = Отключете ключодържателя, за да ги видите
settings-passwords-apps-description = Какво пазят приложенията тук и кога са го използвали
settings-passwords-apps-allowed = Кои приложения могат да използват паролите ви
settings-passwords-apps-allowed-hint = Задава се в Приложения

## Passwords and keys: apps with access

settings-passwords-stores = Данни за вход в приложения
settings-passwords-stores-count = { $count ->
    [one] { $count } запазен вход
   *[other] { $count } запазени входа
}
settings-passwords-forget = Забрави
settings-passwords-forget-title = Да се забрави ли запазеното от { $app }?
settings-passwords-forget-description = { $app } губи данните за вход, които е пазило тук, така че може да се наложи да влезете отново.

## Passwords and keys: recent access

settings-passwords-history = Скорошен достъп
settings-passwords-history-read = { $app } използва „{ $item }“
settings-passwords-history-read-unnamed = { $app } използва запазена парола
settings-passwords-history-saved = { $app } запази „{ $item }“
settings-passwords-history-saved-unnamed = { $app } запази парола
settings-passwords-history-deleted = { $app } изтри „{ $item }“
settings-passwords-history-deleted-unnamed = { $app } изтри запазена парола
settings-passwords-history-denied = На { $app } не беше разрешено да използва „{ $item }“
settings-passwords-history-denied-unnamed = На { $app } не беше разрешено да използва запазена парола
settings-passwords-history-signed = { $app } подписа с „{ $item }“
settings-passwords-history-signed-unnamed = { $app } подписа със запазена парола
settings-passwords-history-clear = Изчистване на историята
settings-passwords-history-clear-button = Изчисти
settings-passwords-history-clear-title = Да се изчисти ли скорошният достъп?
settings-passwords-history-clear-confirm = Списъкът с това кои приложения и кога са използвали ключодържателя се изтрива. Запазените пароли и ключове остават непроменени.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH ключове
settings-passwords-ssh-unnamed = Ключ без име
settings-passwords-ssh-in-chip = Пази се в чипа за сигурност
settings-passwords-ssh-added = Добавен { $when }
settings-passwords-ssh-confirm = Питане преди всяко използване
settings-passwords-ssh-confirm-label = Питане преди всяко използване на { $name }
settings-passwords-ssh-add-row = Добавяне на ключ
settings-passwords-ssh-remove-title = Да се премахне ли „{ $name }“?
settings-passwords-ssh-remove-chip = Той съществува само в чипа за сигурност на този компютър, така че ще изчезне завинаги. Сървърите, които приемат само този ключ, вече няма да ви пускат с него.
settings-passwords-ssh-remove-description = Сървърите, които приемат само този ключ, вече няма да ви пускат с него. Това не може да бъде отменено.
settings-passwords-ssh-add-title = Добавяне на SSH ключ
settings-passwords-ssh-add-description = На този компютър се създава нов ключ. Копирайте публичния му ключ на сървърите, в които искате да влизате.
settings-passwords-ssh-name = Име
settings-passwords-ssh-name-placeholder = Например служебен лаптоп
settings-passwords-ssh-chip = Пазене в чипа за сигурност
settings-passwords-ssh-chip-description = Никога не може да бъде копиран от този компютър, дори от вас
settings-passwords-ssh-chip-unsupported = Чипът за сигурност на този компютър не може да съхранява SSH ключове
settings-passwords-ssh-add = Добави ключ
