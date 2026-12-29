## Shared buttons

settings-protection-cancel = Откажи
settings-protection-close = Затвори
settings-protection-restart = Рестартирај
settings-protection-remove = Отстрани
settings-protection-turn-on = Вклучи
settings-protection-set-up = Постави

## Privacy: screen lock

settings-privacy-screen-lock = Заклучување на екранот
settings-privacy-screen-off = Екранот се гаси
settings-privacy-screen-off-never = Никогаш
settings-privacy-lock-when-off = Заклучи го екранот кога ќе се изгаси
settings-privacy-lock-after = Заклучи по
settings-privacy-lock-after-hint = Колку да се чека откако екранот ќе се изгаси
settings-privacy-lock-immediately = Веднаш

## Privacy: location, camera and microphone

settings-privacy-app-access = Пристап на апликации
settings-privacy-location-services = Услуги за локација
settings-privacy-location-services-hint = Им дозволува на апликациите да откријат каде сте, за мапи, временска прогноза и временски зони
settings-privacy-camera-allow = Дозволи им на апликациите да ја користат камерата
settings-privacy-microphone-allow = Дозволи им на апликациите да го користат микрофонот

## Privacy: file history

settings-privacy-file-history = Историја на датотеки
settings-privacy-remember-files = Памти ги неодамна користените датотеки
settings-privacy-keep-history = Чувај ја историјата
settings-privacy-keep-forever = Засекогаш
settings-privacy-clear-history = Исчисти ја историјата
settings-privacy-clear = Исчисти
settings-privacy-clear-title = Да се исчисти историјата на датотеки?
settings-privacy-clear-description = Апликациите повеќе нема да ги прикажуваат датотеките што неодамна сте ги отвориле. Датотеките остануваат каде што се.

## Privacy: trash and temporary files

settings-privacy-cleanup = Корпа и привремени датотеки
settings-privacy-empty-trash = Автоматски празни ја корпата
settings-privacy-delete-temp = Автоматски бриши ги привремените датотеки
settings-privacy-delete-temp-hint = Вашите датотеки во привремени папки што ништо не ги користело во последно време
settings-privacy-delete-after = Избриши по

## Security: summary at the top of the page

settings-security-protections = Заштити
settings-security-protected = Вашиот уред е заштитен
settings-security-could-be-safer = Вашиот уред може да биде побезбеден
settings-security-not-encrypted-description = Неговиот диск не е шифриран, па секој што ќе го извади може да ги чита вашите датотеки.
settings-security-firmware-ready-description = Ажурирањата на фирмверот за вашиот хардвер се подготвени во Ажурирања.
settings-security-encrypted-secure-boot = Вашиот диск е шифриран, а Secure Boot проверува како се стартува.
settings-security-encrypted = Вашиот диск е шифриран.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Само доверлив софтвер може да го стартува овој компјутер
settings-security-chip = Безбедносен чип
settings-security-chip-description = Ги чува клучевите безбедни и проверува како се стартувал овој компјутер
settings-firmware-updates-ready = Ажурирањата на фирмверот се подготвени
settings-firmware-updates-count = { $count ->
    [one] { $count } ажурирање за вашиот хардвер во Ажурирања
   *[other] { $count } ажурирања за вашиот хардвер во Ажурирања
}

## Security: signed startup

settings-security-signed-startup = Потпишано стартување
settings-security-signed-startup-on = Менито за подигање и системот се потпишани за овој компјутер
settings-security-signed-startup-purpose = Дозволува стартување само на софтвер потпишан за овој компјутер
settings-security-signed-startup-restart = Ќе се користи откако ќе рестартирате
settings-security-try-again = Обиди се повторно

## Security: games with anti-cheat

settings-security-anti-cheat = Игри со заштита од мамење
settings-security-anti-cheat-ready = Подготвено за игри со заштита од мамење
settings-security-anti-cheat-removing = Отстранете ги другите клучеви на синиот екран кога ќе рестартирате
settings-security-anti-cheat-luft-key = Epic сè уште треба да го додаде клучот на Luft во својата листа
settings-security-anti-cheat-ready-description = Игрите можат да проверат како се стартувал овој компјутер

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Отстранете ги клучевите кога ќе рестартирате
settings-security-key-steps-remove-description = По рестартирањето, син екран прашува за отстранување клучеви. Чека само 10 секунди, затоа притиснете кое било копче штом ќе се појави.
settings-security-key-enter = Enter
settings-security-key-code = Код { $code }
settings-security-key-steps-remove-missed = Ако го пропуштите, компјутерот се стартува вообичаено и можете повторно да се обидете тука.
settings-security-later = Подоцна
settings-security-restart-now = Рестартирај сега

## Security: hardware security level

settings-security-hardware = Хардверска безбедност
settings-security-hardware-level-0 = Вашиот хардвер има малку од заштитите што би можел да ги има
settings-security-hardware-level-1 = Вашиот хардвер ги има основните заштити
settings-security-hardware-level-2 = Вашиот хардвер ги има важните заштити
settings-security-hardware-level-3 = Вашиот хардвер е добро заштитен
settings-security-hardware-level-4 = Вашиот хардвер се штити сам додека работи
settings-security-hardware-level-5 = Вашиот хардвер се штити сам и може да го докаже тоа
settings-security-hardware-description = { $summary }, ниво { $level } од { $highest }.
settings-security-hardware-next = За следното ниво
settings-security-hardware-highest = Ова е највисокото постоечко ниво.
settings-security-hardware-inactive = Моментално не се активни
settings-security-hardware-fix-maker = { $count ->
    [one] Само производителот на вашиот компјутер може да го додаде ова, обично со ажурирање на фирмверот:
   *[other] Само производителот на вашиот компјутер може да ги додаде овие, обично со ажурирање на фирмверот:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Ова може да се вклучи во поставките на фирмверот на вашиот компјутер:
   *[other] Овие може да се вклучат во поставките на фирмверот на вашиот компјутер:
}
settings-security-hardware-fix-system = { $count ->
    [one] Ова зависи од тоа како е поставен системот:
   *[other] Овие зависат од тоа како е поставен системот:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Ова не е достапно на овој компјутер:
   *[other] Овие не се достапни на овој компјутер:
}

## Device encryption

settings-encryption = Шифрирање на уредот
settings-encryption-not-encrypted = Исклучено
settings-encryption-starts-differently = Овој компјутер сега се стартува поинаку

## Device encryption: other drives

settings-encryption-drives = Други дискови
settings-encryption-drives-hint = Шифрирајте други дискови и USB-мемории во Дискови
settings-encryption-drive-encrypting = Се шифрира диск, { $percent } завршено
settings-encryption-drive-encrypting-paused = Се шифрира диск, паузирано на { $percent }
settings-encryption-drive-decrypting = Се дешифрира диск, { $percent } завршено
settings-encryption-drive-decrypting-paused = Се дешифрира диск, паузирано на { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } шифриран диск се отклучува со овој компјутер
   *[other] { $count } шифрирани диска се отклучуваат со овој компјутер
}

## Passwords and keys (the keyring)

settings-passwords-title = Лозинки и клучеви
settings-passwords-not-running = Привезокот за клучеви не работи
settings-passwords-locked = Заклучено
settings-passwords-contents = { $count ->
    [0] Сè уште нема ништо зачувано
    [one] { $count } лозинка или клуч
   *[other] { $count } лозинки и клучеви
}
settings-passwords-protected-chip = Заштитено со вашата лозинка и безбедносниот чип
settings-passwords-protected = Заштитено со вашата лозинка
settings-passwords-unlock = Отклучи
settings-passwords-lock = Заклучи
settings-passwords-seal-title = Запечати со безбедносниот чип
settings-passwords-seal-description = Нивните копии не може да се отворат на друг компјутер
settings-passwords-seal = Запечати
settings-passwords-fingerprint-on = Се отклучува со вашиот отпечаток од прст
settings-passwords-fingerprint-on-description = Најавувањето со него ги отклучува и вашите лозинки
settings-passwords-fingerprint = Отклучувај со отпечаток од прст
settings-passwords-fingerprint-description = Прво додајте отпечаток од прст во Корисници
settings-passwords-pin = Барај PIN по отпечатокот од прст
settings-passwords-pin-locked = Отклучете го привезокот за клучеви за да го промените ова
settings-passwords-pin-description = За отпечатокот од прст сам да не може да ги отклучи
settings-passwords-lock-with-screen = Заклучувај заедно со екранот
settings-passwords-apps = Најави и активност на апликациите
settings-passwords-apps-locked = Отклучете го привезокот за клучеви за да ги видите
settings-passwords-apps-description = Што чуваат апликациите тука и кога го користеле
settings-passwords-apps-allowed = Кои апликации можат да ги користат вашите лозинки
settings-passwords-apps-allowed-hint = Се поставува во Апликации

## Passwords and keys: apps with access

settings-passwords-stores = Најави од апликации
settings-passwords-stores-count = { $count ->
    [one] { $count } зачувана најава
   *[other] { $count } зачувани најави
}
settings-passwords-forget = Заборави
settings-passwords-forget-title = Да се заборави она што го зачува апликацијата { $app }?
settings-passwords-forget-description = Апликацијата { $app } ги губи најавите што ги чувала тука, па можеби ќе треба повторно да се најавите во неа.

## Passwords and keys: recent access

settings-passwords-history = Неодамнешен пристап
settings-passwords-history-read = { $app } користеше „{ $item }“
settings-passwords-history-read-unnamed = { $app } користеше зачувана лозинка
settings-passwords-history-saved = { $app } зачува „{ $item }“
settings-passwords-history-saved-unnamed = { $app } зачува лозинка
settings-passwords-history-deleted = { $app } избриша „{ $item }“
settings-passwords-history-deleted-unnamed = { $app } избриша зачувана лозинка
settings-passwords-history-denied = На апликацијата { $app } не ѝ беше дозволено да користи „{ $item }“
settings-passwords-history-denied-unnamed = На апликацијата { $app } не ѝ беше дозволено да користи зачувана лозинка
settings-passwords-history-signed = { $app } потпиша со „{ $item }“
settings-passwords-history-signed-unnamed = { $app } потпиша со зачувана лозинка
settings-passwords-history-clear = Исчисти ја историјата
settings-passwords-history-clear-button = Исчисти
settings-passwords-history-clear-title = Да се исчисти неодамнешниот пристап?
settings-passwords-history-clear-confirm = Листата со тоа кои апликации го користеле привезокот за клучеви и кога се брише. Зачуваните лозинки и клучеви остануваат какви што се.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-клучеви
settings-passwords-ssh-unnamed = Клуч без име
settings-passwords-ssh-in-chip = Се чува во безбедносниот чип
settings-passwords-ssh-added = Додаден { $when }
settings-passwords-ssh-confirm = Прашувај пред секое користење
settings-passwords-ssh-confirm-label = Прашувај пред секое користење на { $name }
settings-passwords-ssh-add-row = Додај клуч
settings-passwords-ssh-remove-title = Да се отстрани „{ $name }“?
settings-passwords-ssh-remove-chip = Постои само во безбедносниот чип на овој компјутер, па ќе исчезне засекогаш. Серверите што го прифаќаат само овој клуч повеќе нема да ве пуштат со него.
settings-passwords-ssh-remove-description = Серверите што го прифаќаат само овој клуч повеќе нема да ве пуштат со него. Ова не може да се врати.
settings-passwords-ssh-add-title = Додавање SSH-клуч
settings-passwords-ssh-add-description = На овој компјутер се создава нов клуч. Копирајте го неговиот јавен клуч на серверите на кои сакате да се најавувате.
settings-passwords-ssh-name = Име
settings-passwords-ssh-name-placeholder = На пример, работен лаптоп
settings-passwords-ssh-chip = Чувај го во безбедносниот чип
settings-passwords-ssh-chip-description = Никогаш не може да се копира од овој компјутер, дури ни од вас
settings-passwords-ssh-chip-unsupported = Безбедносниот чип на овој компјутер не може да чува SSH-клучеви
settings-passwords-ssh-add = Додај клуч
