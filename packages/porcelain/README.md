# Porcelain

Porcelain is the shared interface library for [Luft’s Adler apps](../../apps/native). It uses Adler’s TSX components, system text and native Wayland windows.

Use `Shell` for the sidebar and title bar. Give it a title, optional leading controls and actions, and the contents of the page. Group related icon actions in a `ToolbarGroup`. Set `locationBar` on a shell with an editable path so the field moves to a second row in narrow windows. The sidebar folds away as space runs out. Omit `sidebar` for a window with no navigation. For a compact window with its own draggable heading, omit `title` to keep just the close button over the inset surface. A `Scroll` inside the page keeps the title bar in place. Use `onOffset` to show a title in the toolbar when the page heading scrolls out of view.

`TextField` takes a value accessor and an `onChange` callback. It supports pointer and keyboard selection, word movement and clipboard shortcuts. Set `secret` for passwords to mask the text and disable copying and cutting it. Check `textFocused()` and `dialogOpen()` before handling app shortcuts. Put a `Dialog` in the shell’s `overlay` and pass actions as `Button` children. A busy button disables input and shows its own spinner.

`Search` uses Ctrl+F to focus and Escape to clear. `NavItem` and `IconButton` accept reactive selection state. Set `plate` on a group of `NavItem` entries to give their icons a rounded background. Set `keepFocus` on an `IconButton` that adjusts a search filter so typing can continue in the field.

Use a [Mochi](../symbols) name for icons. The same palette supplies Tailwind classes and the `colors` export. The window follows the desktop’s light and dark style, high contrast and text size. Use `t` with a Fluent message from the app or shared controls.
