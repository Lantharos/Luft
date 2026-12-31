## Shared buttons

settings-protection-cancel = Откажи
settings-protection-close = Затвори
settings-protection-restart = Поново покрени
settings-protection-remove = Уклони
settings-protection-turn-on = Укључи
settings-protection-set-up = Подеси

## Privacy: screen lock

settings-privacy-screen-lock = Закључавање екрана
settings-privacy-screen-off = Екран се искључује
settings-privacy-screen-off-never = Никад
settings-privacy-lock-when-off = Закључај екран кад се искључи
settings-privacy-lock-after = Закључај после
settings-privacy-lock-after-hint = Колико да се чека кад се екран искључи
settings-privacy-lock-immediately = Одмах

## Privacy: location, camera and microphone

settings-privacy-app-access = Приступ апликација
settings-privacy-location-services = Услуге локације
settings-privacy-location-services-hint = Омогућава апликацијама да утврде где сте, за мапе, временску прогнозу и временске зоне
settings-privacy-camera-allow = Дозволи апликацијама да користе камеру
settings-privacy-microphone-allow = Дозволи апликацијама да користе микрофон

## Privacy: file history

settings-privacy-file-history = Историја датотека
settings-privacy-remember-files = Памти недавно коришћене датотеке
settings-privacy-keep-history = Чувај историју
settings-privacy-keep-forever = Заувек
settings-privacy-clear-history = Обриши историју
settings-privacy-clear = Обриши
settings-privacy-clear-title = Обрисати историју датотека?
settings-privacy-clear-description = Апликације више неће приказивати датотеке које сте недавно отварали. Саме датотеке остају где јесу.

## Privacy: trash and temporary files

settings-privacy-cleanup = Смеће и привремене датотеке
settings-privacy-empty-trash = Аутоматски испразни смеће
settings-privacy-delete-temp = Аутоматски бриши привремене датотеке
settings-privacy-delete-temp-hint = Ваше датотеке у привременим фасциклама које ништа није скоро користило
settings-privacy-delete-after = Избриши после

## Security: summary at the top of the page

settings-security-protections = Заштите
settings-security-protected = Ваш уређај је заштићен
settings-security-could-be-safer = Ваш уређај може бити безбеднији
settings-security-not-encrypted-description = Његов диск није шифрован, па свако ко га извади може да чита ваше датотеке.
settings-security-firmware-ready-description = Ажурирања фирмвера за ваш хардвер спремна су у одељку Ажурирања.
settings-security-encrypted-secure-boot = Ваш диск је шифрован, а Secure Boot проверава како се рачунар покреће.
settings-security-encrypted = Ваш диск је шифрован.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Само поуздани софтвер може да покрене овај рачунар
settings-security-chip = Безбедносни чип
settings-security-chip-description = Чува кључеве и проверава како се овај рачунар покренуо
settings-firmware-updates-ready = Ажурирања фирмвера су спремна
settings-firmware-updates-count = { $count ->
    [one] { $count } ажурирање за ваш хардвер у одељку Ажурирања
    [few] { $count } ажурирања за ваш хардвер у одељку Ажурирања
   *[other] { $count } ажурирања за ваш хардвер у одељку Ажурирања
}

## Security: signed startup

settings-security-signed-startup = Потписано покретање
settings-security-signed-startup-on = Мени за покретање и систем су потписани за овај рачунар
settings-security-signed-startup-purpose = Дозвољава покретање само софтверу потписаном за овај рачунар
settings-security-signed-startup-restart = Почиње да се користи после поновног покретања
settings-security-try-again = Покушај поново

## Security: games with anti-cheat

settings-security-anti-cheat = Игре са заштитом од варања
settings-security-anti-cheat-ready = Спремно за игре са заштитом од варања
settings-security-anti-cheat-removing = Уклоните остале кључеве на плавом екрану при поновном покретању
settings-security-anti-cheat-luft-key = Epic још треба да дода кључ система Luft на своју листу
settings-security-anti-cheat-ready-description = Игре могу да провере како се овај рачунар покренуо

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Уклоните кључеве при поновном покретању
settings-security-key-steps-remove-description = После поновног покретања појавиће се плави екран који пита за уклањање кључева. Чека само 10 секунди, па притисните било који тастер чим се појави.
settings-security-key-enter = Enter
settings-security-key-code = Код { $code }
settings-security-key-steps-remove-missed = Ако га пропустите, рачунар се покреће као и обично и можете поново да покушате овде.
settings-security-later = Касније
settings-security-restart-now = Поново покрени сада

## Security: hardware security level

settings-security-hardware = Безбедност хардвера
settings-security-hardware-level-0 = Ваш хардвер има мало заштита које би могао да има
settings-security-hardware-level-1 = Ваш хардвер има основне заштите
settings-security-hardware-level-2 = Ваш хардвер има важне заштите
settings-security-hardware-level-3 = Ваш хардвер је добро заштићен
settings-security-hardware-level-4 = Ваш хардвер штити сам себе док ради
settings-security-hardware-level-5 = Ваш хардвер штити сам себе и може то да докаже
settings-security-hardware-description = { $summary }, ниво { $level } од { $highest }.
settings-security-hardware-next = За следећи ниво
settings-security-hardware-highest = Ово је највиши ниво који постоји.
settings-security-hardware-inactive = Тренутно није активно
settings-security-hardware-fix-maker = { $count ->
    [one] Ово може да дода само произвођач вашег рачунара, обично ажурирањем фирмвера:
   *[other] Ово може да дода само произвођач вашег рачунара, обично ажурирањем фирмвера:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Ово може да се укључи у подешавањима фирмвера вашег рачунара:
   *[other] Ово може да се укључи у подешавањима фирмвера вашег рачунара:
}
settings-security-hardware-fix-system = { $count ->
    [one] Ово зависи од тога како је систем подешен:
   *[other] Ово зависи од тога како је систем подешен:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Ово није доступно на овом рачунару:
   *[other] Ово није доступно на овом рачунару:
}

## Device encryption

settings-encryption = Шифровање уређаја
settings-encryption-not-encrypted = Искључено
settings-encryption-starts-differently = Овај рачунар се сада другачије покреће

## Device encryption: other drives

settings-encryption-drives = Остали дискови
settings-encryption-drives-hint = Шифрујте остале дискове и USB флеш меморије у апликацији Дискови
settings-encryption-drive-encrypting = Диск се шифрује, готово { $percent }
settings-encryption-drive-encrypting-paused = Диск се шифрује, паузирано на { $percent }
settings-encryption-drive-decrypting = Диск се дешифрује, готово { $percent }
settings-encryption-drive-decrypting-paused = Диск се дешифрује, паузирано на { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } шифровани диск се откључава са овим рачунаром
    [few] { $count } шифрована диска се откључавају са овим рачунаром
   *[other] { $count } шифрованих дискова се откључава са овим рачунаром
}

## Passwords and keys (the keyring)

settings-passwords-title = Лозинке и кључеви
settings-passwords-not-running = Привезак кључева није покренут
settings-passwords-locked = Закључано
settings-passwords-contents = { $count ->
    [0] Још ништа није сачувано
    [one] { $count } сачувана ставка
    [few] { $count } сачуване ставке
   *[other] { $count } сачуваних ставки
}
settings-passwords-protected-chip = Заштићено вашом лозинком и безбедносним чипом
settings-passwords-protected = Заштићено вашом лозинком
settings-passwords-unlock = Откључај
settings-passwords-lock = Закључај
settings-passwords-seal-title = Запечати безбедносним чипом
settings-passwords-seal-description = Њихове копије не могу да се отворе на другом рачунару
settings-passwords-seal = Запечати
settings-passwords-fingerprint-on = Откључава се вашим отиском прста
settings-passwords-fingerprint-on-description = Пријава отиском прста откључава и ваше лозинке
settings-passwords-fingerprint = Откључавање отиском прста
settings-passwords-fingerprint-description = Прво додајте отисак прста у одељку Корисници
settings-passwords-pin = Тражи PIN после отиска прста
settings-passwords-pin-locked = Откључајте привезак кључева да бисте ово променили
settings-passwords-pin-description = Да их сам отисак прста не би могао откључати
settings-passwords-lock-with-screen = Закључавај заједно са екраном
settings-passwords-apps = Пријаве и активност апликација
settings-passwords-apps-locked = Откључајте привезак кључева да бисте их видели
settings-passwords-apps-description = Шта апликације овде чувају и када су то користиле
settings-passwords-apps-allowed = Које апликације смеју да користе ваше лозинке
settings-passwords-apps-allowed-hint = Подешава се у одељку Апликације

## Passwords and keys: apps with access

settings-passwords-stores = Пријаве апликација
settings-passwords-stores-count = { $count ->
    [one] { $count } сачувана пријава
    [few] { $count } сачуване пријаве
   *[other] { $count } сачуваних пријава
}
settings-passwords-forget = Заборави
settings-passwords-forget-title = Заборавити шта је апликација { $app } сачувала?
settings-passwords-forget-description = Апликација { $app } губи пријаве које је овде чувала, па ћете можда морати поново да се пријавите у њу.

## Passwords and keys: recent access

settings-passwords-history = Недавни приступ
settings-passwords-history-read = Апликација { $app } је користила „{ $item }“
settings-passwords-history-read-unnamed = Апликација { $app } је користила сачувану лозинку
settings-passwords-history-saved = Апликација { $app } је сачувала „{ $item }“
settings-passwords-history-saved-unnamed = Апликација { $app } је сачувала лозинку
settings-passwords-history-deleted = Апликација { $app } је избрисала „{ $item }“
settings-passwords-history-deleted-unnamed = Апликација { $app } је избрисала сачувану лозинку
settings-passwords-history-denied = Апликацији { $app } није дозвољено да користи „{ $item }“
settings-passwords-history-denied-unnamed = Апликацији { $app } није дозвољено да користи сачувану лозинку
settings-passwords-history-signed = Апликација { $app } је потписала помоћу „{ $item }“
settings-passwords-history-signed-unnamed = Апликација { $app } је потписала помоћу сачуване лозинке
settings-passwords-history-clear = Обриши историју
settings-passwords-history-clear-button = Обриши
settings-passwords-history-clear-title = Обрисати недавни приступ?
settings-passwords-history-clear-confirm = Листа апликација које су користиле привезак кључева и када се брише. Сачуване лозинке и кључеви остају какви јесу.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH кључеви
settings-passwords-ssh-unnamed = Кључ без назива
settings-passwords-ssh-in-chip = Чува се у безбедносном чипу
settings-passwords-ssh-added = Додат { $when }
settings-passwords-ssh-confirm = Питај пре сваке употребе
settings-passwords-ssh-confirm-label = Питај пре сваке употребе кључа { $name }
settings-passwords-ssh-add-row = Додај кључ
settings-passwords-ssh-remove-title = Уклонити „{ $name }“?
settings-passwords-ssh-remove-chip = Постоји само у безбедносном чипу овог рачунара, па нестаје заувек. Сервери који прихватају само овај кључ више вас неће пустити с њим.
settings-passwords-ssh-remove-description = Сервери који прихватају само овај кључ више вас неће пустити с њим. Ово не може да се опозове.
settings-passwords-ssh-add-title = Додајте SSH кључ
settings-passwords-ssh-add-description = Нови кључ се прави на овом рачунару. Копирајте његов јавни кључ на сервере на које желите да се пријављујете.
settings-passwords-ssh-name = Назив
settings-passwords-ssh-name-placeholder = На пример, пословни лаптоп
settings-passwords-ssh-chip = Чувај у безбедносном чипу
settings-passwords-ssh-chip-description = Никад не може да се копира са овог рачунара, чак ни од вас
settings-passwords-ssh-chip-unsupported = Безбедносни чип овог рачунара не може да чува SSH кључеве
settings-passwords-ssh-add = Додај кључ
