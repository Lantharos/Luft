## Shared buttons

settings-protection-cancel = Скасувати
settings-protection-close = Закрити
settings-protection-restart = Перезавантажити
settings-protection-remove = Вилучити
settings-protection-turn-on = Увімкнути
settings-protection-set-up = Налаштувати

## Privacy: screen lock

settings-privacy-screen-lock = Блокування екрана
settings-privacy-screen-off = Вимкнення екрана
settings-privacy-screen-off-never = Ніколи
settings-privacy-lock-when-off = Блокувати екран, коли він вимикається
settings-privacy-lock-after = Блокувати через
settings-privacy-lock-after-hint = Скільки чекати після вимкнення екрана
settings-privacy-lock-immediately = Одразу

## Privacy: location, camera and microphone

settings-privacy-app-access = Доступ застосунків
settings-privacy-location-services = Служби розташування
settings-privacy-location-services-hint = Дає програмам змогу визначати, де ви, для карт, погоди й часових поясів
settings-privacy-camera-allow = Дозволити програмам використовувати камеру
settings-privacy-microphone-allow = Дозволити програмам використовувати мікрофон

## Privacy: file history

settings-privacy-file-history = Журнал файлів
settings-privacy-remember-files = Запам’ятовувати нещодавно використані файли
settings-privacy-keep-history = Зберігати журнал
settings-privacy-keep-forever = Завжди
settings-privacy-clear-history = Очистити журнал
settings-privacy-clear = Очистити
settings-privacy-clear-title = Очистити журнал файлів?
settings-privacy-clear-description = Програми більше не показуватимуть нещодавно відкриті файли. Самі файли залишаться на своїх місцях.

## Privacy: trash and temporary files

settings-privacy-cleanup = Кошик і тимчасові файли
settings-privacy-empty-trash = Автоматично очищати кошик
settings-privacy-delete-temp = Автоматично видаляти тимчасові файли
settings-privacy-delete-temp-hint = Ваші файли в тимчасових папках, які останнім часом не використовувалися
settings-privacy-delete-after = Видаляти через

## Security: summary at the top of the page

settings-security-protections = Засоби захисту
settings-security-protected = Ваш пристрій захищено
settings-security-could-be-safer = Ваш пристрій можна захистити краще
settings-security-not-encrypted-description = Його диск не зашифровано, тож будь-хто, хто його вийме, зможе прочитати ваші файли.
settings-security-firmware-ready-description = Оновлення мікропрограми для вашого обладнання готові на сторінці «Оновлення».
settings-security-encrypted-secure-boot = Ваш диск зашифровано, а Secure Boot перевіряє, як він запускається.
settings-security-encrypted = Ваш диск зашифровано.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Запускати цей комп’ютер може лише надійне програмне забезпечення
settings-security-chip = Процесор безпеки
settings-security-chip-description = Зберігає ключі в безпеці й перевіряє, як запустився цей комп’ютер
settings-firmware-updates-ready = Оновлення мікропрограми готові
settings-firmware-updates-count = { $count ->
    [one] { $count } оновлення для вашого обладнання на сторінці «Оновлення»
    [few] { $count } оновлення для вашого обладнання на сторінці «Оновлення»
    [many] { $count } оновлень для вашого обладнання на сторінці «Оновлення»
   *[other] { $count } оновлення для вашого обладнання на сторінці «Оновлення»
}

## Security: signed startup

settings-security-signed-startup = Підписаний запуск
settings-security-signed-startup-on = Меню завантаження й система підписані для цього комп’ютера
settings-security-signed-startup-purpose = Дозволяє запускати лише програмне забезпечення, підписане для цього комп’ютера
settings-security-signed-startup-restart = Почне діяти після перезавантаження
settings-security-try-again = Спробувати ще раз

## Security: games with anti-cheat

settings-security-anti-cheat = Ігри з античитом
settings-security-anti-cheat-ready = Готово до ігор з античитом
settings-security-anti-cheat-removing = Вилучіть інші ключі на синьому екрані під час перезавантаження
settings-security-anti-cheat-luft-key = Epic ще має додати ключ системи Luft до свого списку
settings-security-anti-cheat-ready-description = Ігри можуть перевіряти, як запустився цей комп’ютер

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Вилучіть ключі під час перезавантаження
settings-security-key-steps-remove-description = Після перезавантаження з’явиться синій екран із запитанням про вилучення ключів. Він чекає лише 10 секунд, тож натисніть будь-яку клавішу, щойно він з’явиться.
settings-security-key-enter = Enter
settings-security-key-code = Код { $code }
settings-security-key-steps-remove-missed = Якщо ви не встигнете, комп’ютер запуститься як зазвичай, і ви зможете спробувати ще раз тут.
settings-security-later = Пізніше
settings-security-restart-now = Перезавантажити зараз

## Security: hardware security level

settings-security-hardware = Апаратна безпека
settings-security-hardware-level-0 = Ваше обладнання має небагато з можливих засобів захисту
settings-security-hardware-level-1 = Ваше обладнання має базовий захист
settings-security-hardware-level-2 = Ваше обладнання має важливі засоби захисту
settings-security-hardware-level-3 = Ваше обладнання добре захищене
settings-security-hardware-level-4 = Ваше обладнання захищає себе під час роботи
settings-security-hardware-level-5 = Ваше обладнання захищає себе й може це довести
settings-security-hardware-description = { $summary }, рівень { $level } з { $highest }.
settings-security-hardware-next = Для наступного рівня
settings-security-hardware-highest = Це найвищий можливий рівень.
settings-security-hardware-inactive = Зараз неактивні
settings-security-hardware-fix-maker = { $count ->
    [one] Додати це може лише виробник вашого комп’ютера, зазвичай оновленням мікропрограми:
    [few] Додати їх може лише виробник вашого комп’ютера, зазвичай оновленням мікропрограми:
    [many] Додати їх може лише виробник вашого комп’ютера, зазвичай оновленням мікропрограми:
   *[other] Додати їх може лише виробник вашого комп’ютера, зазвичай оновленням мікропрограми:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Це можна ввімкнути в параметрах мікропрограми комп’ютера:
    [few] Їх можна ввімкнути в параметрах мікропрограми комп’ютера:
    [many] Їх можна ввімкнути в параметрах мікропрограми комп’ютера:
   *[other] Їх можна ввімкнути в параметрах мікропрограми комп’ютера:
}
settings-security-hardware-fix-system = { $count ->
    [one] Це залежить від того, як налаштовано систему:
    [few] Вони залежать від того, як налаштовано систему:
    [many] Вони залежать від того, як налаштовано систему:
   *[other] Вони залежать від того, як налаштовано систему:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Це недоступно на цьому комп’ютері:
    [few] Вони недоступні на цьому комп’ютері:
    [many] Вони недоступні на цьому комп’ютері:
   *[other] Вони недоступні на цьому комп’ютері:
}

## Device encryption

settings-encryption = Шифрування пристрою
settings-encryption-not-encrypted = Вимкнено
settings-encryption-starts-differently = Цей комп’ютер тепер запускається інакше

## Device encryption: other drives

settings-encryption-drives = Інші диски
settings-encryption-drives-hint = Шифруйте інші диски й USB-накопичувачі у програмі «Диски»
settings-encryption-drive-encrypting = Шифрування диска, виконано { $percent }
settings-encryption-drive-encrypting-paused = Шифрування диска призупинено на { $percent }
settings-encryption-drive-decrypting = Розшифрування диска, виконано { $percent }
settings-encryption-drive-decrypting-paused = Розшифрування диска призупинено на { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } зашифрований диск розблоковується разом із цим комп’ютером
    [few] { $count } зашифровані диски розблоковуються разом із цим комп’ютером
    [many] { $count } зашифрованих дисків розблоковуються разом із цим комп’ютером
   *[other] { $count } зашифрованого диска розблоковуються разом із цим комп’ютером
}

## Passwords and keys (the keyring)

settings-passwords-title = Паролі й ключі
settings-passwords-not-running = В’язка ключів не працює
settings-passwords-locked = Заблоковано
settings-passwords-contents = { $count ->
    [0] Ще нічого не збережено
    [one] { $count } пароль або ключ
    [few] { $count } паролі або ключі
    [many] { $count } паролів або ключів
   *[other] { $count } пароля або ключа
}
settings-passwords-protected-chip = Захищено вашим паролем і процесором безпеки
settings-passwords-protected = Захищено вашим паролем
settings-passwords-unlock = Розблокувати
settings-passwords-lock = Заблокувати
settings-passwords-seal-title = Запечатати процесором безпеки
settings-passwords-seal-description = Їхні копії не можна буде відкрити на іншому комп’ютері
settings-passwords-seal = Запечатати
settings-passwords-fingerprint-on = Розблоковується відбитком пальця
settings-passwords-fingerprint-on-description = Вхід за відбитком також розблоковує ваші паролі
settings-passwords-fingerprint = Розблоковувати відбитком пальця
settings-passwords-fingerprint-description = Спершу додайте відбиток на сторінці «Користувачі»
settings-passwords-pin = Запитувати PIN-код після відбитка
settings-passwords-pin-locked = Розблокуйте в’язку ключів, щоб змінити це
settings-passwords-pin-description = Щоб самого відбитка не було досить для розблокування
settings-passwords-lock-with-screen = Блокувати разом з екраном
settings-passwords-apps = Облікові дані та активність програм
settings-passwords-apps-locked = Розблокуйте в’язку ключів, щоб їх побачити
settings-passwords-apps-description = Що програми зберігають тут і коли це використовували
settings-passwords-apps-allowed = Які програми можуть використовувати ваші паролі
settings-passwords-apps-allowed-hint = Налаштовується на сторінці «Програми»

## Passwords and keys: apps with access

settings-passwords-stores = Облікові дані програм
settings-passwords-stores-count = { $count ->
    [one] Збережено облікових даних: { $count }
    [few] Збережено облікових даних: { $count }
    [many] Збережено облікових даних: { $count }
   *[other] Збережено облікових даних: { $count }
}
settings-passwords-forget = Забути
settings-passwords-forget-title = Забути, що зберегла програма { $app }?
settings-passwords-forget-description = Програма { $app } втратить збережені тут облікові дані, тож, можливо, у неї доведеться ввійти знову.

## Passwords and keys: recent access

settings-passwords-history = Нещодавній доступ
settings-passwords-history-read = Програма { $app } використала «{ $item }»
settings-passwords-history-read-unnamed = Програма { $app } використала збережений пароль
settings-passwords-history-saved = Програма { $app } зберегла «{ $item }»
settings-passwords-history-saved-unnamed = Програма { $app } зберегла пароль
settings-passwords-history-deleted = Програма { $app } видалила «{ $item }»
settings-passwords-history-deleted-unnamed = Програма { $app } видалила збережений пароль
settings-passwords-history-denied = Програмі { $app } не дозволено використати «{ $item }»
settings-passwords-history-denied-unnamed = Програмі { $app } не дозволено використати збережений пароль
settings-passwords-history-signed = Програма { $app } підписала за допомогою «{ $item }»
settings-passwords-history-signed-unnamed = Програма { $app } підписала за допомогою збереженого пароля
settings-passwords-history-clear = Очистити журнал
settings-passwords-history-clear-button = Очистити
settings-passwords-history-clear-title = Очистити нещодавній доступ?
settings-passwords-history-clear-confirm = Список програм, що користувалися в’язкою ключів, і часу доступу буде стерто. Збережені паролі й ключі залишаться без змін.

## Passwords and keys: SSH keys

settings-passwords-ssh = Ключі SSH
settings-passwords-ssh-unnamed = Ключ без назви
settings-passwords-ssh-in-chip = Зберігається в процесорі безпеки
settings-passwords-ssh-added = Додано { $when }
settings-passwords-ssh-confirm = Запитувати перед кожним використанням
settings-passwords-ssh-confirm-label = Запитувати перед кожним використанням ключа { $name }
settings-passwords-ssh-add-row = Додати ключ
settings-passwords-ssh-remove-title = Вилучити «{ $name }»?
settings-passwords-ssh-remove-chip = Він існує лише в процесорі безпеки цього комп’ютера, тож його буде втрачено назавжди. Сервери, що приймають лише цей ключ, більше не пустять вас із ним.
settings-passwords-ssh-remove-description = Сервери, що приймають лише цей ключ, більше не пустять вас із ним. Цю дію не можна скасувати.
settings-passwords-ssh-add-title = Додати ключ SSH
settings-passwords-ssh-add-description = Новий ключ буде створено на цьому комп’ютері. Скопіюйте його відкритий ключ на сервери, на які хочете входити.
settings-passwords-ssh-name = Назва
settings-passwords-ssh-name-placeholder = Наприклад, робочий ноутбук
settings-passwords-ssh-chip = Зберігати в процесорі безпеки
settings-passwords-ssh-chip-description = Його ніколи не можна буде скопіювати з цього комп’ютера, навіть вам
settings-passwords-ssh-chip-unsupported = Процесор безпеки цього комп’ютера не може зберігати ключі SSH
settings-passwords-ssh-add = Додати ключ
