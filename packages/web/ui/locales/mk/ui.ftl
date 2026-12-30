## Window title bar buttons (screen-reader labels)

ui-window-minimize = Минимизирај
ui-window-maximize = Максимизирај
ui-window-close = Затвори

## Text editing context menu

ui-edit-cut = Исечи
ui-edit-copy = Копирај
ui-edit-paste = Залепи
ui-edit-select-all = Избери сè

## Form controls

ui-select-placeholder = Изберете
ui-password-show = Прикажи ја лозинката
ui-password-hide = Скриј ја лозинката
ui-toast-dismiss = Отфрли

## Media playback controls

ui-media-play = Пушти
ui-media-pause = Паузирај
ui-media-mute = Исклучи звук
ui-media-unmute = Вклучи звук
ui-media-volume = Јачина на звук
ui-media-position = Позиција

## Pictures in documents

ui-remote-images-hidden = Сликите од интернет се скриени
ui-remote-images-show = Прикажи

## Splitting a drive between Windows and Luft

ui-split-space = Простор за Luft
ui-split-windows-size = { $size }, зафатени { $used }

## Recovery key

ui-recovery-key-label = Клуч за обновување { $key }
ui-recovery-key-save = Зачувај во датотека
ui-recovery-key-print = Печати
ui-recovery-key-copy = Копирај
ui-recovery-key-saved = Зачувано
ui-recovery-key-printing = Испратено до печатачот
ui-recovery-key-copied = Копирано

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Десен показалец
    .inline = десниот показалец
ui-finger-left-index = Лев показалец
    .inline = левиот показалец
ui-finger-right-thumb = Десен палец
    .inline = десниот палец
ui-finger-left-thumb = Лев палец
    .inline = левиот палец
ui-finger-right-middle = Десен среден прст
    .inline = десниот среден прст
ui-finger-left-middle = Лев среден прст
    .inline = левиот среден прст
ui-finger-right-ring = Десен прстенест прст
    .inline = десниот прстенест прст
ui-finger-left-ring = Лев прстенест прст
    .inline = левиот прстенест прст
ui-finger-right-little = Десен мал прст
    .inline = десниот мал прст
ui-finger-left-little = Лев мал прст
    .inline = левиот мал прст

ui-fingerprint-place = Ставете го { $finger } на сензорот.
ui-fingerprint-swipe = Повлечете го { $finger } преку сензорот.
ui-fingerprint-stage-passed = Добро. Подигнете го прстот, па ставете го повторно.
ui-fingerprint-stage-passed-swipe = Добро. Повлечете повторно.
ui-fingerprint-retry = Прстот не беше добро прочитан. Обидете се повторно.
ui-fingerprint-swipe-too-short = Повлечете малку побавно.
ui-fingerprint-not-centered = Ставете го прстот на средината на сензорот.
ui-fingerprint-remove-and-retry = Подигнете го прстот и обидете се повторно.
ui-fingerprint-added = Отпечатокот од прст е додаден.
ui-fingerprint-full = Читачот нема место за уште еден отпечаток од прст.
ui-fingerprint-disconnected = Читачот на отпечатоци од прсти престана да одговара. Обидете се повторно за момент.
ui-fingerprint-duplicate = Овој прст е веќе зачуван во читачот, веројатно од Windows или од друга сметка. Користете друг прст.
ui-fingerprint-failed = Отпечатокот од прст не можеше да се додаде. Обидете се повторно.

## Sizes and times

ui-time-just-now = токму сега
ui-time-yesterday = Вчера, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Откажи
ui-dialog-close = Затвори
ui-dialog-back = Назад
ui-dialog-continue = Продолжи
ui-dialog-done = Готово

## Passphrases

ui-passphrase-field = Тајна фраза
ui-passphrase-confirm = Потврда
ui-passphrase-type-again = Внесете го повторно
ui-passphrase-length = { $min ->
    [one] Најмалку { $min } знак
   *[other] Најмалку { $min } знаци
}
ui-passphrase-mismatch = Тајните фрази не се совпаѓаат

## Encryption

ui-encryption-checking = Се проверува

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Користете најмалку { $count } знак
   *[other] Користете најмалку { $count } знаци
}
ui-password-strength-weak = Слаба. Подолгите лозинки со мешавина од зборови потешко се погодуваат.
ui-password-strength-fair = Солидна. Со уште неколку знаци ќе биде посилна.
ui-password-strength-strong = Силна

## Color picker

ui-color-lightness = Светлина
