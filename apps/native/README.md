# Luft apps on Adler

Settings, Rover and Schelf have development builds here. The image still ships their Sabine builds. Each app keeps its native interface and backend in its own `adler` directory. [Porcelain](../../packages/porcelain) supplies the window, navigation, controls and appearance. [Building with Adler](https://docs.luft.computer/build/adler/) describes the renderer and input APIs.

Use sibling checkouts of [Adler](https://github.com/Lantharos/Adler), [Kestrel](https://github.com/Lantharos/Kestrel) and Luft. Install the dependencies at the Luft root and in this directory.

```sh
bun install
cd apps/native
bun install
bun run preview settings
bun run preview rover "$HOME/Pictures"
bun run preview schelf
```

Each preview opens in a nested Kestrel window. It compiles the desktop schemas and keeps settings in memory until the window closes. Files, installed launchers and links are real. The apps read artwork and translations from the checkout.

- Settings opens Appearance and includes a selection of desktop, input, accessibility and privacy controls.
- Rover browses local folders. Search filters the current folder. File management and file dialogs still use the installed app.
- Schelf combines listings in this checkout with installed launchers. Product pages can open the store. Installation, updates and account management still use the installed app.

Run `bun run check`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` here. To run directly on a desktop with matching Kestrel protocols and schemas, use `cargo run --bin settings`, `cargo run --bin rover` or `cargo run --bin schelf`. Direct launches use your normal desktop settings.
