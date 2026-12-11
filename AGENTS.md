# Agent instructions

Luft is a desktop operating system built from this repository as one signed bootc image on Fedora. [How Luft fits together](https://docs.luft.computer/inside/architecture/) is the map, and each folder's README says how to build and test it.

| Path | Holds |
| --- | --- |
| `kestrel` | The desktop: Mutter patches in `compositor`, the native shell in `engine`, the interface in `ui`, test sessions in `tools` |
| `apps` | Luft's apps, `system` in the image and `store` on schelf.store |
| `services`, `security` | The D-Bus services apps reach the system through, trustd among them |
| `packages` | Shared Rust crates and web packages, translations in `i18n` |
| `extensions` | Luft's own desktop extensions |
| `sushi` | The boot splash and SushiBoot |
| `os` | The image, the USB stick, VMs and the development layer |
| `web` | The website and the documentation site, `web/docs` |

## Before you finish

- Run what checks the code you touched: `cargo fmt`, `cargo clippy --all-targets -- -D warnings` and `cargo test` for Rust, `bun run check` for TypeScript and Svelte, and the scripts in `.github/scripts` when units, `/etc` paths or D-Bus interfaces change. [Testing](https://docs.luft.computer/inside/testing/) and [Testing apps, services and VMs](https://docs.luft.computer/inside/testing-vms/) cover the rest.
- Update the page in `web/docs` that describes behaviour you changed. Use Luft pages say how to use something, Build for Luft pages (`web/docs/.../build`) what apps and extensions can use, and Inside Luft pages (`.../inside`) how it works and why. READMEs stay short and link there.

## Rules

- No AI or tool attribution lines, such as Co-Authored-By or "Generated with", in commits or pull requests.
- No comments that explain logic; make the code say it.
- No dead code, compatibility layers, fallbacks or migrations for old behaviour.
- New strings go into the English Fluent files only; translators add the rest.
- Test boot, disk and install changes in the VMs in `os/vm`, never on the host with loop devices or mounts.
- Point `KESTREL_SESSION_DIR` and `KESTREL_CAPTURE_DIR` at scratch folders for headless test sessions, never remove `session.sh`'s blocking service files, and never type a real password into a prompt.
- Everything is named `com.lantharos.*`, and the product is called Luft.
- Performance never regresses: no polling where a signal exists, no redrawing more than changed, nothing running while it can't be seen.
- Files stay around 500 lines and folders around 10 files, grouped by what they're for.
- No tests that only restate the code or guard against a removed feature coming back.
- Use the latest versions of libraries.

## Interface

- Apps and Kestrel follow [Desktop conventions](https://docs.luft.computer/build/conventions/) strictly: the cursor, ellipses, selection, keyboard, menus, dialogs and feedback.
- Icons are Mochi, from `kestrel/symbols` (`@luft/symbols` in apps). Draw a missing one there rather than using another set.
- Text uses the system font through `@luft/ui`; apps load no fonts of their own.
- Controls are Luft's own, never the browser's: no native selects, checkboxes, file inputs or date pickers.
- Follow the existing colours and surfaces in `@luft/ui` and Kestrel's theme. No gradients, badges, eyebrows (small text above a heading), uppercase letter-spaced text, or borders and cards around everything.
- Keep text short: nothing wraps past two lines without reason, and copy never mentions how something is built or that it changed.
- Something that reveals more opens a dialog instead of expanding in place. Hover changes colour slightly and never lifts or grows anything; only taskbar app icons lift.
- Show work in progress where it happens, like a spinning button, not as extra status text elsewhere.

Maintainers keep private working notes outside the repository; an agent whose environment gives it access to them should read them first.
