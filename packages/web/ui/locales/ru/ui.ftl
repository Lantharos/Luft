## Window title bar buttons (screen-reader labels)

ui-window-minimize = Свернуть
ui-window-maximize = Развернуть
ui-window-close = Закрыть

## Text editing context menu

ui-edit-cut = Вырезать
ui-edit-copy = Копировать
ui-edit-paste = Вставить
ui-edit-select-all = Выделить всё

## Form controls

ui-select-placeholder = Выберите
ui-password-show = Показать пароль
ui-password-hide = Скрыть пароль
ui-toast-dismiss = Закрыть

## Media playback controls

ui-media-play = Воспроизвести
ui-media-pause = Пауза
ui-media-mute = Выключить звук
ui-media-unmute = Включить звук
ui-media-volume = Громкость
ui-media-position = Позиция воспроизведения

## Pictures in documents

ui-remote-images-hidden = Изображения из интернета скрыты
ui-remote-images-show = Показать

## Splitting a drive between Windows and Luft

ui-split-space = Место для Luft
ui-split-windows-size = { $size }, занято: { $used }

## Recovery key

ui-recovery-key-label = Ключ восстановления { $key }
ui-recovery-key-save = Сохранить в файл
ui-recovery-key-print = Распечатать
ui-recovery-key-copy = Копировать
ui-recovery-key-saved = Сохранено
ui-recovery-key-printing = Отправлено на печать
ui-recovery-key-copied = Скопировано

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Правый указательный палец
    .inline = правым указательным пальцем
ui-finger-left-index = Левый указательный палец
    .inline = левым указательным пальцем
ui-finger-right-thumb = Правый большой палец
    .inline = правым большим пальцем
ui-finger-left-thumb = Левый большой палец
    .inline = левым большим пальцем
ui-finger-right-middle = Правый средний палец
    .inline = правым средним пальцем
ui-finger-left-middle = Левый средний палец
    .inline = левым средним пальцем
ui-finger-right-ring = Правый безымянный палец
    .inline = правым безымянным пальцем
ui-finger-left-ring = Левый безымянный палец
    .inline = левым безымянным пальцем
ui-finger-right-little = Правый мизинец
    .inline = правым мизинцем
ui-finger-left-little = Левый мизинец
    .inline = левым мизинцем

ui-fingerprint-place = Прикоснитесь к сканеру { $finger }.
ui-fingerprint-swipe = Проведите { $finger } по сканеру.
ui-fingerprint-stage-passed = Хорошо. Поднимите палец и приложите его снова.
ui-fingerprint-stage-passed-swipe = Хорошо. Проведите ещё раз.
ui-fingerprint-retry = Отпечаток не распознан. Попробуйте ещё раз.
ui-fingerprint-swipe-too-short = Проведите чуть медленнее.
ui-fingerprint-not-centered = Приложите палец к центру сканера.
ui-fingerprint-remove-and-retry = Поднимите палец и попробуйте ещё раз.
ui-fingerprint-added = Отпечаток пальца добавлен.
ui-fingerprint-full = В сканере не осталось места для нового отпечатка.
ui-fingerprint-disconnected = Сканер отпечатков перестал отвечать. Попробуйте ещё раз чуть позже.
ui-fingerprint-duplicate = Этот палец уже сохранён в сканере — вероятно, в Windows или другой учётной записи. Используйте другой палец.
ui-fingerprint-failed = Не удалось добавить этот отпечаток. Попробуйте ещё раз.

## Sizes and times

ui-time-just-now = только что
ui-time-yesterday = Вчера, { $time }
ui-power-watts = { $watts } Вт

## Dialog buttons

ui-dialog-cancel = Отмена
ui-dialog-close = Закрыть
ui-dialog-back = Назад
ui-dialog-continue = Продолжить
ui-dialog-done = Готово

## Passphrases

ui-passphrase-field = Парольная фраза
ui-passphrase-confirm = Подтверждение
ui-passphrase-type-again = Введите ещё раз
ui-passphrase-length = { $min ->
    [one] Не менее { $min } символа
    [few] Не менее { $min } символов
    [many] Не менее { $min } символов
   *[other] Не менее { $min } символа
}
ui-passphrase-mismatch = Парольные фразы не совпадают

## Encryption

ui-encryption-checking = Проверка

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Используйте не менее { $count } символа
    [few] Используйте не менее { $count } символов
    [many] Используйте не менее { $count } символов
   *[other] Используйте не менее { $count } символа
}
ui-password-strength-weak = Слабый. Длинный пароль из нескольких слов подобрать сложнее.
ui-password-strength-fair = Средний. Ещё несколько символов сделают его надёжнее.
ui-password-strength-strong = Надёжный

## Color picker

ui-color-lightness = Светлота
