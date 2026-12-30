## Window title bar buttons (screen-reader labels)

ui-window-minimize = Умањи
ui-window-maximize = Увећај
ui-window-close = Затвори

## Text editing context menu

ui-edit-cut = Исеци
ui-edit-copy = Копирај
ui-edit-paste = Налепи
ui-edit-select-all = Изабери све

## Form controls

ui-select-placeholder = Изаберите
ui-password-show = Прикажи лозинку
ui-password-hide = Сакриј лозинку
ui-toast-dismiss = Одбаци

## Media playback controls

ui-media-play = Пусти
ui-media-pause = Паузирај
ui-media-mute = Искључи звук
ui-media-unmute = Укључи звук
ui-media-volume = Јачина звука
ui-media-position = Позиција

## Pictures in documents

ui-remote-images-hidden = Слике са веба су сакривене
ui-remote-images-show = Прикажи

## Splitting a drive between Windows and Luft

ui-split-space = Простор за Luft
ui-split-windows-size = { $size }, заузето { $used }

## Recovery key

ui-recovery-key-label = Кључ за опоравак { $key }
ui-recovery-key-save = Сачувај у датотеку
ui-recovery-key-print = Одштампај
ui-recovery-key-copy = Копирај
ui-recovery-key-saved = Сачувано
ui-recovery-key-printing = Послато штампачу
ui-recovery-key-copied = Копирано

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Десни кажипрст
    .inline = десни кажипрст
ui-finger-left-index = Леви кажипрст
    .inline = леви кажипрст
ui-finger-right-thumb = Десни палац
    .inline = десни палац
ui-finger-left-thumb = Леви палац
    .inline = леви палац
ui-finger-right-middle = Десни средњи прст
    .inline = десни средњи прст
ui-finger-left-middle = Леви средњи прст
    .inline = леви средњи прст
ui-finger-right-ring = Десни домали прст
    .inline = десни домали прст
ui-finger-left-ring = Леви домали прст
    .inline = леви домали прст
ui-finger-right-little = Десни мали прст
    .inline = десни мали прст
ui-finger-left-little = Леви мали прст
    .inline = леви мали прст

ui-fingerprint-place = Ставите { $finger } на сензор.
ui-fingerprint-swipe = Превуците { $finger } преко сензора.
ui-fingerprint-stage-passed = Добро. Подигните прст, па га поново ставите.
ui-fingerprint-stage-passed-swipe = Добро. Превуците поново.
ui-fingerprint-retry = Очитавање није успело. Покушајте поново.
ui-fingerprint-swipe-too-short = Превуците мало спорије.
ui-fingerprint-not-centered = Поставите прст на средину сензора.
ui-fingerprint-remove-and-retry = Подигните прст и покушајте поново.
ui-fingerprint-added = Отисак прста је додат.
ui-fingerprint-full = Читач нема места за још један отисак прста.
ui-fingerprint-disconnected = Читач отиска прста је престао да одговара. Покушајте поново за тренутак.
ui-fingerprint-duplicate = Читач већ има сачуван овај прст, вероватно преко система Windows или другог налога. Користите други прст.
ui-fingerprint-failed = Додавање овог отиска прста није успело. Покушајте поново.

## Sizes and times

ui-time-just-now = управо сада
ui-time-yesterday = Јуче, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Откажи
ui-dialog-close = Затвори
ui-dialog-back = Назад
ui-dialog-continue = Настави
ui-dialog-done = Готово

## Passphrases

ui-passphrase-field = Приступна фраза
ui-passphrase-confirm = Потврда
ui-passphrase-type-again = Унесите поново
ui-passphrase-length = { $min ->
    [one] Најмање { $min } знак
    [few] Најмање { $min } знака
   *[other] Најмање { $min } знакова
}
ui-passphrase-mismatch = Приступне фразе се не поклапају

## Encryption

ui-encryption-checking = Провера

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Користите најмање { $count } знак
    [few] Користите најмање { $count } знака
   *[other] Користите најмање { $count } знакова
}
ui-password-strength-weak = Слаба. Дуже лозинке састављене од више речи теже је погодити.
ui-password-strength-fair = Осредња. Са још неколико знакова биће јача.
ui-password-strength-strong = Јака

## Color picker

ui-color-lightness = Светлина
