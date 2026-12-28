# Porcelain

Porcelain is the shared interface library for [Luft’s Adler apps](../../apps/native). It uses Adler’s TSX components, system text and native Wayland windows.

Use `Shell` for the sidebar and title bar. Give it a title, optional leading controls and actions, and the contents of the page. A `Scroll` inside the page keeps the title bar in place. `Search` uses Ctrl+F to focus and Escape to clear. `NavItem` and `IconButton` accept reactive selection state.

Use a [Mochi](../symbols) name for icons. The same palette supplies Tailwind classes and the `colors` export. The window follows the desktop’s light and dark style, high contrast and text size. Use `t` with a Fluent message from the app or shared controls.
