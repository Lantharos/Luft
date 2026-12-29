## Buttons used across steps

setup-continue = Продовжити
setup-back = Назад
setup-cancel = Скасувати
setup-not-now = Не зараз
setup-try-again = Спробувати ще раз
setup-restart = Перезавантажити
setup-restart-now = Перезавантажити зараз
setup-restart-later = Перезавантажити пізніше
setup-saving = Збереження

## Install progress, shown at the bottom of every step while Luft copies

setup-installing-label = Встановлення Luft
setup-installing-progress = Встановлення, { $progress }

## Choosing from a list (language, keyboard, time zone)

setup-picker-search = Пошук
setup-picker-no-match = Нічого не знайдено

## Welcome step: language, keyboard and time zone

setup-region-title = Вітаємо в Luft
setup-region-language = Мова
setup-region-keyboard = Клавіатура
setup-region-time-zone = Часовий пояс
setup-region-intro-guessed-computer = Почнімо налаштування. Ці значення визначено за даними комп’ютера, тож змініть те, що не підходить.
setup-region-intro-guessed = Почнімо налаштування. Автоматично визначено { $guesses }, тож змініть те, що не підходить.
setup-region-guess-from-computer = { $fields } за даними комп’ютера
setup-region-guess-from-network = { $fields } за даними мережі
setup-region-field-language = мову
setup-region-field-keyboard = клавіатуру
setup-region-field-time-zone = часовий пояс

## Where Luft goes

setup-destination-choose-title = Куди встановити Luft?
setup-destination-choose-description = Виберіть, як розмістити Luft на цьому комп’ютері. Нічого не зміниться, доки ви не підтвердите.
setup-destination-alongside-title = Звільнити місце поруч із Windows
setup-destination-alongside-description = Windows займатиме менше місця, щоб звільнити простір для Luft. Ваші файли у Windows залишаться без змін.
setup-destination-whole-title = Вибір диска
setup-destination-whole-description = Luft займе весь диск. Усе, що на ньому є, буде стерто.
setup-destination-custom-title = Вибір місця для Luft
setup-destination-custom-description = Розподіліть диски на свій розсуд у програмі «Диски».
setup-destination-meet-title = Поруч із Windows
setup-destination-meet-description = Це місце вже звільнено за допомогою Meet Luft, тож Windows залишиться без змін.
setup-destination-meet-drive-title = На диску { $drive }
setup-destination-meet-drive-description = Це місце вже звільнено на іншому диску за допомогою Meet Luft, і Luft запускається звідти з власними файлами запуску.
setup-destination-looking = Перевірка дисків

setup-destination-meet-choice = Поруч із Windows
setup-destination-meet-choice-description = Використати { $size }, звільнені за допомогою Meet Luft поруч із Windows.
setup-destination-meet-drive-choice = На диску { $drive }
setup-destination-meet-drive-choice-description = Використати { $size }, звільнені за допомогою Meet Luft на диску { $drive }.
setup-destination-alongside-choice = Поруч із { $windows }
setup-destination-alongside-choice-description = Залишити Windows і її файли, а частину диска віддати Luft.
setup-destination-whole-choice = Використати весь диск
setup-destination-whole-choice-description = Стерти диск і повністю віддати його Luft.
setup-destination-try-choice = Просто спробувати Luft
setup-destination-custom-choice = Власний варіант
setup-destination-custom-choice-description = Розподіліть розділи самостійно в програмі «Диски».

setup-destination-more-options = Інші варіанти
setup-destination-starting = Запуск
setup-destination-install = Встановити Luft

## Confirming where Luft goes

setup-confirm-erase-title = Стерти { $drive }?
setup-confirm-shrink-title = Зменшити Windows до { $size }?
setup-confirm-meet-title = Встановити Luft поруч із Windows?
setup-confirm-meet-drive-title = Встановити Luft на диск { $drive }?
setup-confirm-free-title = Встановити Luft у вільне місце?
setup-confirm-erase-description = Усе, що є на цьому диску, буде стерто остаточно, зокрема інші системи й файли.
setup-confirm-install-description = Luft одразу почне копіювання. Тим часом можна налаштувати обліковий запис.
setup-confirm-erase = Стерти й встановити
setup-confirm-install = Встановити

## Making room next to Windows

setup-alongside-hint = Перетягніть, щоб розподілити { $drive } між Windows і Luft. Windows збереже всі свої файли й трохи місця на майбутнє.
setup-windows-bitlocker = Windows тримає цей диск заблокованим за допомогою BitLocker, тому Luft не може звільнити на ньому місце. Вимкніть у Windows шифрування пристрою або зменште диск у програмі «Керування дисками» й виберіть вільне місце в пункті «Власний варіант».
setup-windows-hibernated = Windows перебуває в сплячому режимі або була вимкнена зі швидким запуском, тому її диск не можна безпечно змінити. Запустіть Windows, утримуйте Shift, вибираючи «Завершити роботу», а потім знову запустіть Luft.
setup-windows-dirty = Спершу диск Windows потрібно швидко перевірити. Запустіть Windows, один раз перезавантажте її, а потім знову запустіть Luft.
setup-windows-full = Windows потрібен майже весь її диск. Звільніть у Windows приблизно { $size }, а потім знову запустіть Luft.

## Room made by Meet Luft

setup-meet-room-luft = Luft, { $size }
setup-meet-room-packed = Речі, які ви спакували у Windows ({ $size }), буде розпаковано у ваш новий обліковий запис.

## Windows options

setup-windows-fast-startup = Вимкнути швидкий запуск у Windows
setup-windows-fast-startup-description = Тоді Windows вимикатиметься повністю, тож звук, Wi-Fi і Bluetooth у Luft запускатимуться з нуля, а її диск залишатиметься доступним.
setup-windows-clock = Правильний час в обох системах
setup-windows-bluetooth = Перенести пристрої Bluetooth
setup-windows-bluetooth-description = { $count ->
    [one] { $count } пристрій, що має пару у Windows, працюватиме в Luft без повторного створення пари.
    [few] { $count } пристрої, що мають пару у Windows, працюватимуть у Luft без повторного створення пари.
    [many] { $count } пристроїв, що мають пару у Windows, працюватимуть у Luft без повторного створення пари.
   *[other] { $count } пристрою, що мають пару у Windows, працюватимуть у Luft без повторного створення пари.
}

## Choosing a drive

setup-drives-label = Диски
setup-drives-none = Немає диска, який може використати Luft. Під’єднайте диск і перевірте знову.
setup-drive-has-systems = Містить { $systems }
setup-drive-empty = Порожній
setup-drive-partitions = { $count ->
    [one] { $count } розділ
    [few] { $count } розділи
    [many] { $count } розділів
   *[other] { $count } розділу
}

## Custom space

setup-custom-open-disks = Відкрити «Диски»
setup-custom-looking = Перевірка
setup-custom-look-again = Перевірити знову
setup-custom-free-label = Вільне місце
setup-custom-free-space = Вільне місце: { $size }
setup-custom-on-drive = На диску { $drive }
setup-custom-none = Звільніть щонайменше { $size } у програмі «Диски», а потім перевірте знову. Luft буде встановлено у вільне місце, яке ви залишите.

## Connecting to the internet

setup-network-title = Під’єднання до інтернету
setup-network-unavailable = Мережі зараз недоступні. Під’єднатися можна пізніше з панелі завдань.
setup-network-looking = Пошук мереж
setup-network-cable = Під’єднано кабелем
setup-network-show-all = Показати всі мережі
setup-network-skip = Пропустити
setup-network-failed = Не вдалося під’єднатися
setup-network-wrong-password = Неправильний пароль
setup-network-connected = Під’єднано
setup-network-connecting = Під’єднання
setup-network-saved = Збережено
setup-network-password = Пароль
setup-network-join = Під’єднатися

## Account

setup-account-title = Хто користуватиметься цим комп’ютером?
setup-account-full-name = Ваше ім’я
setup-account-full-name-example = Леся Українка
setup-account-user-name = Ім’я користувача
setup-account-password = Пароль
setup-account-repeat = Введіть ще раз
setup-account-user-name-invalid = Використовуйте малі латинські літери, цифри, - і _
setup-account-full-name-invalid = Не використовуйте коми й двокрапки
setup-account-mismatch = Паролі не збігаються

## Installing

setup-finishing-failed-title = Не вдалося встановити Luft
setup-finishing-failed-stick = Комп’ютер і далі запускається так само, як раніше. Можна й далі користуватися Luft з USB-накопичувача або перезавантажитися й спробувати ще раз.
setup-finishing-failed-trying = Комп’ютер і далі запускається так само, як раніше. Можна й далі користуватися Luft у поточному вигляді або перезавантажитися й спробувати ще раз.
setup-finishing-use-stick = Користуватися Luft з накопичувача
setup-finishing-keep-trying = Далі пробувати Luft
setup-finishing-installed-title = Luft встановлено
setup-finishing-restart = Перезавантажте комп’ютер, щоб почати роботу.
setup-finishing-description = Luft копіюється на комп’ютер. Це займе кілька хвилин.
setup-finishing-plug-in = Не від’єднуйте комп’ютер від живлення до завершення.
setup-stage-idle = Підготовка
setup-stage-preparing = Звільнення місця для Luft
setup-stage-copying = Копіювання Luft
setup-stage-waiting = Завершення
setup-stage-configuring = Налаштування облікового запису
setup-stage-finished = Готово

## Trusting Luft at startup (Secure Boot key enrollment)
## The firmware screens in these steps are in English, so keep the names of its
## menu items (Enroll MOK, Continue, Yes, Reboot) as they are.

setup-secure-boot-getting = Отримання коду

## Encryption

setup-protect-keep-safe = Зберігайте цей ключ відновлення в надійному місці, окремо від комп’ютера. Він знадобиться, якщо комп’ютер колись не зможе розблокуватися сам.

## Fingerprint

setup-fingerprint-title = Вхід за відбитком пальця
setup-fingerprint-description = Розблоковуйте Luft дотиком замість введення пароля. Інші пальці можна додати пізніше в Параметрах.
setup-fingerprint-which = Який палець?
setup-fingerprint-another = Додати ще один палець?
setup-fingerprint-finger = Палець
setup-fingerprint-no-reader = Сканер відбитків не відповідає. Відбиток можна додати пізніше в Параметрах.
setup-fingerprint-add = Додати відбиток
setup-fingerprint-choose-another = Вибрати інший палець

## Done

setup-ready-title = Усе готово
setup-ready-done = Робочий стіл готовий. Приємної роботи з Luft.
setup-ready-start = Почати роботу з Luft
