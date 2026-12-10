## Fonts

settings-fonts-all = Все шрифты
settings-fonts-search = Поиск шрифтов
settings-fonts-no-match = Шрифтов с таким названием нет
settings-fonts-sample = Съешь же ещё этих мягких французских булок, да выпей чаю
settings-fonts-open = Открыть { $family }
settings-fonts-styles = { $count ->
    [one] { $count } начертание
    [few] { $count } начертания
    [many] { $count } начертаний
   *[other] { $count } начертания
}
settings-fonts-more-for = Ещё для { $family }
settings-fonts-more = Ещё
settings-fonts-use-interface = Сделать системным шрифтом
settings-fonts-use-monospace = Сделать моноширинным шрифтом
settings-fonts-remove = Удалить

## Cursors

settings-cursors-size-default = По умолчанию
settings-cursors-size-medium = Средний
settings-cursors-size-large = Большой
settings-cursors-size-larger = Крупнее
settings-cursors-size-largest = Самый крупный
settings-cursors-store = Скачать курсоры
settings-cursors-search = Поиск курсоров
settings-cursors-order = Сортировка
settings-cursors-order-popular = Популярные
settings-cursors-order-rating = С высоким рейтингом
settings-cursors-order-newest = Новые
settings-cursors-load-failed = Не удалось загрузить курсоры
settings-cursors-try-again = Повторить
settings-cursors-no-match = По запросу «{ $query }» ничего не найдено
settings-cursors-empty = Курсоров пока нет
settings-cursors-no-match-description = Попробуйте запрос короче или другое слово
settings-cursors-store-description = Темы, которыми делится сообщество GNOME-Look
settings-cursors-previous = Назад
settings-cursors-next = Далее
settings-cursors-page = Страница { $page } из { $pages }
settings-cursors-downloads = { $count ->
    [one] { $downloads } скачивание
    [few] { $downloads } скачивания
    [many] { $downloads } скачиваний
   *[other] { $downloads } скачивания
}
settings-cursors-installing = Установка { $name }
settings-cursors-in-use = Используется
settings-cursors-use = Применить
settings-cursors-get = Скачать
settings-cursors-choose-download = Выберите файл для { $name }
settings-cursors-view-online = Открыть на сайте

## Window tiling

settings-tiling-mode = Расположение окон
settings-tiling-mode-off = Выключено
settings-tiling-mode-tiling = Мозаика
settings-tiling-mode-scrolling = Прокрутка
settings-tiling-layout = Раскладка
settings-tiling-layout-dwindle = Спираль
settings-tiling-layout-master = Главное и стопка
settings-tiling-gaps = Отступы
settings-tiling-gaps-none = Нет
settings-tiling-gaps-small = Маленькие
settings-tiling-gaps-medium = Средние
settings-tiling-gaps-large = Большие
settings-tiling-new-windows = Новые окна открываются
settings-tiling-new-beside = Рядом с активным окном
settings-tiling-new-at-end = В конце
settings-tiling-shortcuts = Сочетания клавиш для мозаики
settings-board = Доска
settings-board-description = Дважды нажмите Super или проведите вверх четырьмя пальцами, чтобы разложить окна рабочего пространства рядом
settings-see-through = Полупрозрачные окна
settings-see-through-description = Рабочий стол просвечивает сквозь окна этих приложений. Это можно включить и в меню заголовка окна.
settings-see-through-app = Полупрозрачное: { $app }
settings-see-through-add = Добавить приложение
settings-see-through-add-title = Сделать приложение полупрозрачным
settings-see-through-amount = Насколько прозрачно
settings-see-through-text = Оставлять текст чётким
settings-see-through-text-description = Полупрозрачным становится только фон окна

## Accessibility

settings-accessibility-seeing = Зрение
settings-accessibility-screen-reader = Экранный диктор
settings-accessibility-zoom = Экранная лупа
settings-accessibility-zoom-level = Увеличение
settings-accessibility-zoom-factor = { NUMBER($factor, maximumFractionDigits: 2) }×
settings-accessibility-large-text = Крупный текст
settings-accessibility-high-contrast = Высокая контрастность
settings-accessibility-motion = Движение
settings-accessibility-motion-full = Полное
settings-accessibility-motion-reduced = Уменьшенное
settings-accessibility-motion-off = Выключено
settings-accessibility-cursor-size = Размер курсора
settings-accessibility-typing = Ввод текста
settings-accessibility-osk = Экранная клавиатура
settings-accessibility-typing-assist = Помощь при вводе
settings-accessibility-typing-assist-count = { $count ->
    [0] Отключено
    [one] Включено: { $count }
    [few] Включено: { $count }
    [many] Включено: { $count }
   *[other] Включено: { $count }
}
settings-accessibility-sticky-keys = Залипание клавиш
settings-accessibility-slow-keys = Медленные клавиши
settings-accessibility-slow-keys-delay = Задержка медленных клавиш
settings-accessibility-bounce-keys = Фильтрация повторных нажатий
settings-accessibility-bounce-keys-delay = Задержка фильтрации повторных нажатий
settings-accessibility-pointing = Указатель
settings-accessibility-mouse-keys = Управление указателем с клавиатуры
settings-accessibility-dwell = Щелчок при наведении
settings-accessibility-dwell-time = Задержка
settings-accessibility-hold = Удержание для правого щелчка
settings-accessibility-hold-time = Удерживать
settings-accessibility-locate-pointer = Показывать указатель по нажатию Ctrl
settings-accessibility-hearing = Слух
settings-accessibility-flash = Вспышка при звуковых оповещениях
settings-accessibility-flash-type = Вспышка
settings-accessibility-flash-window = Окно
settings-accessibility-flash-screen = Экран

## Extensions

settings-extensions-custom-color = Свой

## Names luft and the review of changes give settings Customise shows

settings-appearance-style = Стиль
settings-appearance-style-light = Светлый
settings-appearance-style-dark = Тёмный
settings-appearance-style-auto = Авто
settings-appearance-schedule = Включать тёмный режим автоматически
settings-appearance-schedule-sunset = От заката до рассвета
settings-appearance-schedule-custom = По расписанию
settings-appearance-corners = Углы
settings-appearance-corners-rounded = Скруглённые
settings-appearance-corners-square = Прямые
settings-appearance-pure-black = Чистый чёрный
settings-appearance-accent = Цвет акцента
settings-appearance-accent-wallpaper = Из обоев
settings-appearance-accent-white = Белый
settings-appearance-accent-custom = Свой
settings-notifications-content-lock-screen = Показывать текст сообщений на экране блокировки
settings-gust-web = Искать в интернете с помощью
settings-taskbar-shown = Показывать панель задач
settings-taskbar-look = Вид
settings-taskbar-look-glass = Стекло
settings-taskbar-look-solid = Сплошной
settings-taskbar-look-transparent = Прозрачный
settings-taskbar-look-accent = Акцент
settings-taskbar-shape = Форма
settings-taskbar-shape-bar = От края до края
settings-taskbar-shape-floating = Плавающая
settings-taskbar-shape-separate = Раздельная
settings-taskbar-size = Размер
settings-taskbar-auto-hide = Скрывать автоматически
settings-taskbar-hide-never = Никогда
settings-taskbar-hide-always = Всегда
settings-taskbar-hide-windows = Когда её касается окно
settings-taskbar-show-pinned = Показывать закреплённые приложения
settings-taskbar-per-workspace = Только окна текущей рабочей области
settings-taskbar-every-display = Показывать на всех экранах
settings-taskbar-per-display = Только окна того же экрана
