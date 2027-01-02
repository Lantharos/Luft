# Luft apps on Adler

Settings, Rover, Schelf, Terminal, Barometer, Disks, Draft, Keyboards, Magpie and Install Luft are written with Adler. Each app keeps its interface and backend in its own `app` folder, and this workspace builds them. [Kontur](https://github.com/Lantharos/Kontur) supplies the window, navigation, controls and appearance. [Building with Adler](https://docs.luft.computer/build/adler/) describes the renderer and input APIs.

Use sibling checkouts of [Adler](https://github.com/Lantharos/Adler), [Kontur](https://github.com/Lantharos/Kontur), [Kestrel](https://github.com/Lantharos/Kestrel), [Sabine](https://github.com/Lantharos/Sabine) and Luft. Install the dependencies at the Luft root, in Kontur and in this directory, and build [Ghostty’s terminal](../../packages/ghostty) once for Terminal.

```sh
packages/ghostty/build.sh
bun install
cd apps/native
bun install
bun run preview settings
bun run preview rover "$HOME/Pictures"
bun run preview schelf
bun run preview terminal
bun run preview barometer
bun run preview disks
bun run preview draft
bun run preview keyboards
bun run preview magpie "$HOME/Pictures"
bun run preview setup
```

The apps embed their Fluent catalogs at build time. Use `LUFT_LOCALE=de bun run preview settings` to try German or `LUFT_LOCALE=en-XA` to check text expansion. Missing messages use English.

Each preview opens in nested Kestrel with an in-memory settings backend. System and software changes are disabled there. **Rover works on real files**, including when you use the preview command. Use a scratch folder to try file operations. Launchers and links also open real apps.

Name a page to open Settings there, such as `bun run preview settings sound/custom`, and pass installer files after `schelf` to try the installer window. Pages for hardware you don't have stay hidden.

**Barometer shows this computer's own processes**, and End and Force quit work on them. **Disks shows this computer's own drives**, and formatting or changing one there is real.

Rover also serves file dialogs and FileManager1, with `rover --portal-backend` and `rover --file-manager-bus`. Try those in a separate session.

The image ships them as one program, `luft-apps`, linked under each name, so they share their code on disk and in memory. It opens the app it's named after.

Run `bun run check`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` here. To run directly on a desktop with matching Kestrel protocols and schemas, use `cargo run --bin` with the name of the app. Direct launches use your normal desktop settings.
