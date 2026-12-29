## Shared buttons

settings-protection-cancel = Отмена
settings-protection-close = Закрыть
settings-protection-restart = Перезагрузить
settings-protection-remove = Удалить
settings-protection-turn-on = Включить
settings-protection-set-up = Настроить

## Privacy: screen lock

settings-privacy-screen-lock = Блокировка экрана
settings-privacy-screen-off = Отключение экрана
settings-privacy-screen-off-never = Никогда
settings-privacy-lock-when-off = Блокировать экран при его отключении
settings-privacy-lock-after = Блокировать через
settings-privacy-lock-after-hint = Сколько ждать после отключения экрана
settings-privacy-lock-immediately = Сразу

## Privacy: location, camera and microphone

settings-privacy-app-access = Доступ приложений
settings-privacy-location-services = Службы геолокации
settings-privacy-location-services-hint = Приложения могут определять, где вы находитесь, для карт, погоды и часового пояса
settings-privacy-camera-allow = Разрешить приложениям использовать камеру
settings-privacy-microphone-allow = Разрешить приложениям использовать микрофон

## Privacy: file history

settings-privacy-file-history = История файлов
settings-privacy-remember-files = Запоминать недавние файлы
settings-privacy-keep-history = Хранить историю
settings-privacy-keep-forever = Всегда
settings-privacy-clear-history = Очистить историю
settings-privacy-clear = Очистить
settings-privacy-clear-title = Очистить историю файлов?
settings-privacy-clear-description = Приложения больше не будут показывать недавно открытые файлы. Сами файлы останутся на месте.

## Privacy: trash and temporary files

settings-privacy-cleanup = Корзина и временные файлы
settings-privacy-empty-trash = Автоматически очищать корзину
settings-privacy-delete-temp = Автоматически удалять временные файлы
settings-privacy-delete-temp-hint = Ваши файлы во временных папках, которые давно не использовались
settings-privacy-delete-after = Удалять через

## Security: summary at the top of the page

settings-security-protections = Средства защиты
settings-security-protected = Устройство защищено
settings-security-could-be-safer = Устройство можно защитить лучше
settings-security-not-encrypted-description = Его диск не зашифрован, поэтому любой, кто его извлечёт, сможет прочитать ваши файлы.
settings-security-firmware-ready-description = Обновления прошивки для вашего оборудования готовы в разделе «Обновления».
settings-security-encrypted-secure-boot = Диск зашифрован, а Secure Boot проверяет, как он запускается.
settings-security-encrypted = Диск зашифрован.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Запускать этот компьютер может только доверенное ПО
settings-security-chip = Чип безопасности
settings-security-chip-description = Хранит ключи и проверяет, как запускался этот компьютер
settings-firmware-updates-ready = Обновления прошивки готовы
settings-firmware-updates-count = { $count ->
    [one] { $count } обновление для вашего оборудования в разделе «Обновления»
    [few] { $count } обновления для вашего оборудования в разделе «Обновления»
    [many] { $count } обновлений для вашего оборудования в разделе «Обновления»
   *[other] { $count } обновления для вашего оборудования в разделе «Обновления»
}

## Security: signed startup

settings-security-signed-startup = Подписанная загрузка
settings-security-signed-startup-on = Меню загрузки и система подписаны для этого компьютера
settings-security-signed-startup-purpose = Запускаться может только ПО, подписанное для этого компьютера
settings-security-signed-startup-restart = Начнёт действовать после перезагрузки
settings-security-try-again = Повторить

## Security: games with anti-cheat

settings-security-anti-cheat = Игры с античитом
settings-security-anti-cheat-ready = Готово для игр с античитом
settings-security-anti-cheat-removing = Удалите другие ключи на синем экране при перезагрузке
settings-security-anti-cheat-luft-key = Компания Epic ещё должна добавить ключ Luft в свой список
settings-security-anti-cheat-ready-description = Игры могут проверить, как запускался этот компьютер

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Удалите ключи при перезагрузке
settings-security-key-steps-remove-description = После перезагрузки появится синий экран с вопросом об удалении ключей. Он ждёт всего 10 секунд, поэтому сразу нажмите любую клавишу.
settings-security-key-enter = Enter
settings-security-key-code = Код { $code }
settings-security-key-steps-remove-missed = Если вы не успеете, компьютер загрузится как обычно, и здесь можно будет попробовать ещё раз.
settings-security-later = Позже
settings-security-restart-now = Перезагрузить сейчас

## Security: hardware security level

settings-security-hardware = Аппаратная защита
settings-security-hardware-level-0 = У оборудования мало доступных ему средств защиты
settings-security-hardware-level-1 = У оборудования есть базовая защита
settings-security-hardware-level-2 = У оборудования есть важные средства защиты
settings-security-hardware-level-3 = Оборудование хорошо защищено
settings-security-hardware-level-4 = Оборудование защищает себя во время работы
settings-security-hardware-level-5 = Оборудование защищает себя и может это подтвердить
settings-security-hardware-description = { $summary }: уровень { $level } из { $highest }.
settings-security-hardware-next = Для следующего уровня
settings-security-hardware-highest = Это самый высокий уровень.
settings-security-hardware-inactive = Сейчас не действует
settings-security-hardware-fix-maker = { $count ->
    [one] Добавить это может только производитель компьютера, обычно с обновлением прошивки:
    [few] Добавить это может только производитель компьютера, обычно с обновлением прошивки:
    [many] Добавить это может только производитель компьютера, обычно с обновлением прошивки:
   *[other] Добавить это может только производитель компьютера, обычно с обновлением прошивки:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Это можно включить в настройках прошивки компьютера:
    [few] Это можно включить в настройках прошивки компьютера:
    [many] Это можно включить в настройках прошивки компьютера:
   *[other] Это можно включить в настройках прошивки компьютера:
}
settings-security-hardware-fix-system = { $count ->
    [one] Это зависит от настройки системы:
    [few] Это зависит от настройки системы:
    [many] Это зависит от настройки системы:
   *[other] Это зависит от настройки системы:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Это недоступно на этом компьютере:
    [few] Это недоступно на этом компьютере:
    [many] Это недоступно на этом компьютере:
   *[other] Это недоступно на этом компьютере:
}

## Device encryption

settings-encryption = Шифрование устройства
settings-encryption-not-encrypted = Выключено
settings-encryption-starts-differently = Компьютер теперь запускается иначе

## Device encryption: other drives

settings-encryption-drives = Другие диски
settings-encryption-drives-hint = Шифруйте другие диски и USB-накопители в приложении Диски
settings-encryption-drive-encrypting = Шифрование диска, готово { $percent }
settings-encryption-drive-encrypting-paused = Шифрование диска приостановлено на { $percent }
settings-encryption-drive-decrypting = Расшифровка диска, готово { $percent }
settings-encryption-drive-decrypting-paused = Расшифровка диска приостановлена на { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } зашифрованный диск разблокируется вместе с этим компьютером
    [few] { $count } зашифрованных диска разблокируются вместе с этим компьютером
    [many] { $count } зашифрованных дисков разблокируются вместе с этим компьютером
   *[other] { $count } зашифрованного диска разблокируются вместе с этим компьютером
}

## Passwords and keys (the keyring)

settings-passwords-title = Пароли и ключи
settings-passwords-not-running = Связка ключей не запущена
settings-passwords-locked = Заблокировано
settings-passwords-contents = { $count ->
    [0] Пока ничего не сохранено
    [one] { $count } пароль или ключ
    [few] { $count } пароля или ключа
    [many] { $count } паролей и ключей
   *[other] { $count } пароля или ключа
}
settings-passwords-protected-chip = Защищено паролем и чипом безопасности
settings-passwords-protected = Защищено паролем
settings-passwords-unlock = Разблокировать
settings-passwords-lock = Заблокировать
settings-passwords-seal-title = Запечатать чипом безопасности
settings-passwords-seal-description = Их копии нельзя будет открыть на другом компьютере
settings-passwords-seal = Запечатать
settings-passwords-fingerprint-on = Разблокируется отпечатком пальца
settings-passwords-fingerprint-on-description = Вход по отпечатку разблокирует и пароли
settings-passwords-fingerprint = Разблокировка отпечатком пальца
settings-passwords-fingerprint-description = Сначала добавьте отпечаток в разделе «Пользователи»
settings-passwords-pin = Запрашивать PIN-код после отпечатка
settings-passwords-pin-locked = Разблокируйте связку ключей, чтобы изменить это
settings-passwords-pin-description = Чтобы одного отпечатка было недостаточно для разблокировки
settings-passwords-lock-with-screen = Блокировать вместе с экраном
settings-passwords-apps = Данные входа и активность приложений
settings-passwords-apps-locked = Разблокируйте связку ключей, чтобы их увидеть
settings-passwords-apps-description = Что приложения хранят здесь и когда это использовали
settings-passwords-apps-allowed = Какие приложения могут использовать ваши пароли
settings-passwords-apps-allowed-hint = Настраивается в разделе «Приложения»

## Passwords and keys: apps with access

settings-passwords-stores = Данные входа приложений
settings-passwords-stores-count = { $count ->
    [one] Сохранено данных для входа: { $count }
    [few] Сохранено данных для входа: { $count }
    [many] Сохранено данных для входа: { $count }
   *[other] Сохранено данных для входа: { $count }
}
settings-passwords-forget = Забыть
settings-passwords-forget-title = Забыть данные приложения { $app }?
settings-passwords-forget-description = Приложение { $app } потеряет сохранённые здесь данные для входа, и, возможно, в нём придётся войти снова.

## Passwords and keys: recent access

settings-passwords-history = Недавний доступ
settings-passwords-history-read = Приложение { $app } использовало «{ $item }»
settings-passwords-history-read-unnamed = Приложение { $app } использовало сохранённый пароль
settings-passwords-history-saved = Приложение { $app } сохранило «{ $item }»
settings-passwords-history-saved-unnamed = Приложение { $app } сохранило пароль
settings-passwords-history-deleted = Приложение { $app } удалило «{ $item }»
settings-passwords-history-deleted-unnamed = Приложение { $app } удалило сохранённый пароль
settings-passwords-history-denied = Приложению { $app } не разрешено использовать «{ $item }»
settings-passwords-history-denied-unnamed = Приложению { $app } не разрешено использовать сохранённый пароль
settings-passwords-history-signed = Приложение { $app } подписало данные ключом «{ $item }»
settings-passwords-history-signed-unnamed = Приложение { $app } подписало данные сохранённым паролем
settings-passwords-history-clear = Очистить историю
settings-passwords-history-clear-button = Очистить
settings-passwords-history-clear-title = Очистить недавний доступ?
settings-passwords-history-clear-confirm = Список того, какие приложения и когда использовали связку ключей, будет удалён. Сохранённые пароли и ключи останутся без изменений.

## Passwords and keys: SSH keys

settings-passwords-ssh = Ключи SSH
settings-passwords-ssh-unnamed = Ключ без названия
settings-passwords-ssh-in-chip = Хранится в чипе безопасности
settings-passwords-ssh-added = Добавлен { $when }
settings-passwords-ssh-confirm = Спрашивать перед каждым использованием
settings-passwords-ssh-confirm-label = Спрашивать перед каждым использованием ключа { $name }
settings-passwords-ssh-add-row = Добавить ключ
settings-passwords-ssh-remove-title = Удалить «{ $name }»?
settings-passwords-ssh-remove-chip = Ключ хранится только в чипе безопасности этого компьютера, поэтому будет удалён навсегда. Серверы, которые принимают только этот ключ, больше не пустят вас с ним.
settings-passwords-ssh-remove-description = Серверы, которые принимают только этот ключ, больше не пустят вас с ним. Это действие нельзя отменить.
settings-passwords-ssh-add-title = Добавить ключ SSH
settings-passwords-ssh-add-description = Новый ключ будет создан на этом компьютере. Скопируйте его открытый ключ на серверы, на которые хотите входить.
settings-passwords-ssh-name = Название
settings-passwords-ssh-name-placeholder = Например, рабочий ноутбук
settings-passwords-ssh-chip = Хранить в чипе безопасности
settings-passwords-ssh-chip-description = Его нельзя будет скопировать с этого компьютера, даже вам
settings-passwords-ssh-chip-unsupported = Чип безопасности этого компьютера не может хранить ключи SSH
settings-passwords-ssh-add = Добавить ключ
