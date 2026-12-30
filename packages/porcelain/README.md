# Porcelain

Porcelain is the shared interface library for [Luft’s Adler apps](../../apps/native). It uses Adler’s TSX components, system text and native Wayland windows.

Pass a `meter` with a fraction from 0 to 1 and an accessible label to `SidebarItem` to show usage inside the clickable row.

Use `Shell` for the window frame. Put `HistoryButtons` in `leading` and individual `ToolbarButton` controls in `actions`. Toolbar icons brighten on hover and stay bright while selected. Keep history on the left, the title or location in the middle and contextual actions beside the window controls. Avoid repeating a visible action in the toolbar’s More menu. Keep progress on the control that started the task. Drag a window from empty space in its title bar or sidebar. For a custom drop target in the sidebar, put `WindowDragRegion` behind its controls so a drag there can still move the window. Pass the path field’s focus symbol to `locationBar`. The path moves to a second row in narrow windows and takes over the toolbar while you edit it. Omit `sidebar` for a window with no navigation. For a compact window with its own draggable heading, omit `title` to keep just the close button over the inset surface.

`HistoryButtons` handles Alt+Left, Alt+Right and the mouse’s back and forward buttons. Pass `blocked` when an app-specific interaction needs to suspend history navigation. Dialogs and the narrow sidebar already do this.

`Scroll` smooths mouse wheel steps and follows touchpad motion directly. For a virtual list, put `smoothScroll` on the view with `onScroll` and use `settle: "follow"` on the translated rows.

Use `PageTitle` for the title and `PageBody` inside `Scroll` for the page margins. Pass `transition="section"` to a new `Scroll` when switching sections and `"forward"` or `"back"` when moving through history. Keep that node mounted when the page’s data changes. Use `onOffset` to show a title in the toolbar when the page heading scrolls out of view.

For a pane that stays mounted, wrap the contents in `PageTransition`. Pass accessors for the current `location`, the `view` name and optionally the history `depth`. Changing the view or location animates the pane. Updating items in place keeps it still. Use `SidePanel` for a trailing inspector with an `open` accessor and an `overlay` accessor for narrow windows.

For a reversible action, put `<Toast current={notice} dismiss={() => show(null)} />` in the pane that owns the action. Pass an accessor for a `ToastMessage` or `null`. A notice has a title and optional detail, icon, actions and timeout in milliseconds. Pointing at it holds it open. For a longer operation, supply an `activity` render function and replace it with the notice when the operation finishes.

Use `MenuPopup` for menus and submenus. Give `MenuChevron` the same `side` and the `open` accessor that shows the menu. It points toward the menu when closed and reverses while open. It takes Adler’s popup placement and event props plus the width and optional height of the menu. Porcelain sets the surface, insets and motion. `DialogSurface` provides the same backdrop, dismissal and motion as `Dialog` for content with its own header, such as a file preview.

`Slider` takes a `current` accessor and an `apply` callback. Its range defaults to 0 through 1 in steps of 0.01. Supply `format` to describe a value in other units for screen readers.

`TextField` takes a value accessor and an `onChange` callback. Text scrolls horizontally only when the caret would fall outside the field. Double-clicking selects the whole value. It also supports drag and keyboard selection, word movement and clipboard shortcuts. With full motion the caret blinks while the field has focus. Moving it or editing the text starts a new blink cycle. Set `secret` for passwords to mask the text and disable copying and cutting it. Check `textFocused()` and `dialogOpen()` before handling app shortcuts. Put a `Dialog` in the shell’s `overlay` and pass actions as `Button` children. Use `<DialogLayer current={dialog} />` when a signal holds the current dialog’s render function or `null`. It keeps the dialog mounted through its closing animation. A busy button disables input and shows its own spinner.

`Sidebar` keeps search and an optional footer in place while its entries scroll. The scroll area fills the available height so a growing section can push drives to the bottom. The sidebar is 270 logical pixels wide and folds away as space runs out. Use `SidebarItem` with a plain Mochi icon. The selected icon follows the system accent. Pass artwork in `leading` for an item with its own identity, such as a project with an app icon. Set `tint` for a custom icon color chosen by the user. Only Settings passes a colour as `plate` to distinguish groups. Set `groupStart` on the first entry after a break to include the gap in its hit area. Use `NavItem` for navigation outside the sidebar.

Ctrl+F focuses search and Escape clears it. Set `keepFocus` on an `IconButton` that adjusts a search filter so typing can continue in the field. Use `Segmented` for a short set of mutually exclusive choices. Only the selected option takes the system accent.

Use a [Mochi](../symbols) name for icons. Use `colors.accent` and `colors.accentText` together for selected controls. Use `colors.secondary` and `colors.tertiary` for related categories such as code and images. Use `colors.surface` for panes sharing the main background. These roles follow the current Roof palette while the window is open. Tailwind classes use the base tokens. The window follows the desktop’s light and dark style, high contrast and text size.

Use `t` with a Fluent message from the app or shared controls. Use `language` for text and `formats` for dates and numbers. For 75%, call `percent(0.75)` or `percentPoints(75)`.
