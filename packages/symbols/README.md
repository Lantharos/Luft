# Symbols

Mochi, Luft's own icons, in the two forms this repository needs: the symbolic icon theme the desktop and GTK apps ask for by name, such as `audio-volume-high-symbolic`, in `theme`, and the icons Svelte apps import, as in `import Check from '@luft/symbols/icons/check'`, in `icons`. Those take a `size` and any SVG attribute, and draw in the current text colour.

The drawings are in [Kontur](https://github.com/Lantharos/Kontur/tree/main/icons), which Adler apps take them from directly. To draw or rename one, change it there, in a checkout beside Luft's, run `bun install` in it and then `bun run build` here. Commit `theme` and `icons`, so that building Luft's Svelte apps needs no Kontur checkout. `bun run check` fails when they don't match the drawings.

Theme icons are mirrored where right-to-left languages need it. Mochi has no app icons, and anything it doesn't draw comes from Adwaita.
