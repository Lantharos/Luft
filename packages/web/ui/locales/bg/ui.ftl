## Window title bar buttons (screen-reader labels)

ui-window-minimize = Минимизирай
ui-window-maximize = Максимизирай
ui-window-close = Затвори

## Text editing context menu

ui-edit-cut = Изрежи
ui-edit-copy = Копирай
ui-edit-paste = Постави
ui-edit-select-all = Избери всичко

## Form controls

ui-select-placeholder = Изберете
ui-password-show = Покажи паролата
ui-password-hide = Скрий паролата
ui-toast-dismiss = Затвори

## Media playback controls

ui-media-play = Пусни
ui-media-pause = Пауза
ui-media-mute = Изключи звука
ui-media-unmute = Включи звука
ui-media-volume = Сила на звука
ui-media-position = Позиция

## Pictures in documents

ui-remote-images-hidden = Изображенията от интернет са скрити
ui-remote-images-show = Покажи

## Splitting a drive between Windows and Luft

ui-split-space = Място за Luft
ui-split-windows-size = { $size }, заети { $used }

## Recovery key

ui-recovery-key-label = Ключ за възстановяване { $key }
ui-recovery-key-save = Запази във файл
ui-recovery-key-print = Отпечатай
ui-recovery-key-copy = Копирай
ui-recovery-key-saved = Запазено
ui-recovery-key-printing = Изпратено към принтера
ui-recovery-key-copied = Копирано

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Десен показалец
    .inline = десния показалец
ui-finger-left-index = Ляв показалец
    .inline = левия показалец
ui-finger-right-thumb = Десен палец
    .inline = десния палец
ui-finger-left-thumb = Ляв палец
    .inline = левия палец
ui-finger-right-middle = Десен среден пръст
    .inline = десния среден пръст
ui-finger-left-middle = Ляв среден пръст
    .inline = левия среден пръст
ui-finger-right-ring = Десен безименен пръст
    .inline = десния безименен пръст
ui-finger-left-ring = Ляв безименен пръст
    .inline = левия безименен пръст
ui-finger-right-little = Дясно кутре
    .inline = дясното кутре
ui-finger-left-little = Ляво кутре
    .inline = лявото кутре

ui-fingerprint-place = Поставете { $finger } върху сензора.
ui-fingerprint-swipe = Плъзнете { $finger } по сензора.
ui-fingerprint-stage-passed = Добре. Вдигнете пръста си и го поставете отново.
ui-fingerprint-stage-passed-swipe = Добре. Плъзнете отново.
ui-fingerprint-retry = Отпечатъкът не се прочете добре. Опитайте отново.
ui-fingerprint-swipe-too-short = Плъзнете малко по-бавно.
ui-fingerprint-not-centered = Поставете пръста си в средата на сензора.
ui-fingerprint-remove-and-retry = Вдигнете пръста си и опитайте отново.
ui-fingerprint-added = Отпечатъкът е добавен.
ui-fingerprint-full = В четеца няма място за още отпечатъци.
ui-fingerprint-disconnected = Четецът на отпечатъци спря да отговаря. Опитайте отново след малко.
ui-fingerprint-duplicate = Този пръст вече е запазен в четеца, вероятно от Windows или от друг акаунт. Използвайте друг пръст.
ui-fingerprint-failed = Отпечатъкът не можа да бъде добавен. Опитайте отново.

## Sizes and times

ui-time-just-now = току-що
ui-time-yesterday = Вчера, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Отказ
ui-dialog-close = Затвори
ui-dialog-back = Назад
ui-dialog-continue = Продължи
ui-dialog-done = Готово

## Passphrases

ui-passphrase-field = Парола за диска
ui-passphrase-confirm = Потвърждение
ui-passphrase-type-again = Въведете отново
ui-passphrase-length = { $min ->
    [one] Поне { $min } знак
   *[other] Поне { $min } знака
}
ui-passphrase-mismatch = Паролите за диска не съвпадат

## Encryption

ui-encryption-checking = Проверка

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Използвайте поне { $count } знак
   *[other] Използвайте поне { $count } знака
}
ui-password-strength-weak = Слаба. По-дългите пароли от няколко думи се отгатват по-трудно.
ui-password-strength-fair = Средна. Още няколко знака ще я направят по-силна.
ui-password-strength-strong = Силна

## Color picker

ui-color-lightness = Светлота
