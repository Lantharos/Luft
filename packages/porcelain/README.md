# Porcelain

Porcelain is the shared interface library for [Luft’s Adler apps](../../apps/native). It uses Adler’s TSX components, system text and native Wayland windows.

Use `Shell` for the window frame. Put `HistoryButtons` in `leading` and individual `IconButton` controls in `actions`. Keep history on the left, the title or location in the middle and contextual actions beside the window controls. Avoid repeating a visible action in the toolbar’s More menu. Keep progress on the control that started the task. The title bar has a separate drag area behind the controls. Set `locationBar` for an editable path so the field moves to a second row in narrow windows. Omit `sidebar` for a window with no navigation. For a compact window with its own draggable heading, omit `title` to keep just the close button over the inset surface.

Use `PageTitle` for the title and `PageBody` inside `Scroll` for the page margins. Pass `transition="section"` to a new `Scroll` when switching sections and `"forward"` or `"back"` when moving through history. Keep that node mounted when the page’s data changes. Use `onOffset` to show a title in the toolbar when the page heading scrolls out of view.

`TextField` takes a value accessor and an `onChange` callback. It supports pointer and keyboard selection, word movement and clipboard shortcuts. With full motion the caret blinks while the field has focus. Moving it or editing the text starts a new blink cycle. Set `secret` for passwords to mask the text and disable copying and cutting it. Check `textFocused()` and `dialogOpen()` before handling app shortcuts. Put a `Dialog` in the shell’s `overlay` and pass actions as `Button` children. Use `<DialogLayer current={dialog} />` when a signal holds the current dialog’s render function or `null`. It keeps the dialog mounted through its closing animation. A busy button disables input and shows its own spinner.

`Sidebar` keeps search and an optional footer in place while its entries scroll. The scroll area fills the available height so a growing section can push drives to the bottom. The sidebar is 280 pixels wide and folds away as space runs out. Use `SidebarItem` with a plain Mochi icon. The selected icon follows the system accent. Set `tint` for a custom icon color chosen by the user. Only Settings passes a colour as `plate` to distinguish groups. Set `groupStart` on the first entry after a break to include the gap in its hit area. Use `NavItem` for navigation outside the sidebar.

Ctrl+F focuses search and Escape clears it. Set `keepFocus` on an `IconButton` that adjusts a search filter so typing can continue in the field. Use `Segmented` for a short set of mutually exclusive choices. Only the selected option takes the system accent.

Use a [Mochi](../symbols) name for icons. Use `colors.accent` and `colors.accentText` together for selected controls. Use `colors.secondary` and `colors.tertiary` for related categories such as code and images. Use `colors.surface` for panes sharing the main background. These roles follow the current Roof palette while the window is open. Tailwind classes use the base tokens. The window follows the desktop’s light and dark style, high contrast and text size.

Use `t` with a Fluent message from the app or shared controls. Use `language` for text and `formats` for dates and numbers. For 75%, call `percent(0.75)` or `percentPoints(75)`.
