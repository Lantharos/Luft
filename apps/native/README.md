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

Each preview opens in nested Kestrel with an in-memory settings backend. System and software changes are disabled there. **Rover works on real files**, including when you use the preview command. Use a scratch folder to try file operations. Launchers and links also open real apps.

- Settings opens Appearance. Compare Start layouts, clock faces and app icon styles on the current wallpaper. Choose Tinted to set an icon color. Home has shortcuts for appearance, night light and Do not disturb. In Devices, try typing on the Keyboard page or draw a few strokes on the Pen page. In App windows or Accessibility, hover over a window arrangement or motion option to preview it. Click to apply it. Try the taskbar layouts, search for a setting with Ctrl+F, or visit Keyboard for input sources, shortcuts and dictation. In Extensions, choose the arrow beside an extension to open its settings and permissions. Network profiles include IPv4 and IPv6 routes and enterprise Wi-Fi authentication. Pages that depend on system services show what the session makes available.
- In Rover, Ctrl+L edits the location and Ctrl+T opens a tab. Ctrl+1, Ctrl+2 and Ctrl+3 switch between list, grid and columns. Ctrl+Plus and Ctrl+Minus change the thumbnail size. Ctrl+F searches the current folder and its subfolders. Open a filter and use the arrow keys and Enter to choose a kind, date or size, with or without typing a name. Use **Look inside files** to include text matches. The folder button beside a result selects it in its containing folder. Remote and virtual locations filter the current view. The inspector groups folder contents by file type and shows the combined size of selected files. Use Space to preview a selection or F2 to rename it. Choose Connect to server from More (⋯), or enter the address with Ctrl+L. Undo history for file operations lasts until the window closes. Permanent deletion, remote operations and moves across filesystems are outside that history.
- Schelf shows featured apps in each category and puts exact name matches first in search. Installed separates apps, packages and extensions. The product page shows **Install** when a compatible release is available. The preview reads the system channel but disables installation. Pass installer paths after `schelf` to review each file in its own window. Parcel shows the app name and where the file came from. Choose **Details** for package metadata and permissions. Store links open in the existing store window. A direct launch can install, remove and update software, manage permissions and sources, and sign in to the store. Publishers can manage listings, releases and access requests from their account.

In Rover’s Quick Look, use Up and Down to move between files. Page Up and Page Down turn pages. Use + and − to zoom a picture or PDF, then drag to pan. During audio and video playback, K pauses or resumes, M toggles mute and Left or Right skips five seconds. Press Space again to close. To print, select one or more local pictures, text files or PDFs and choose **Print** from the context menu. The system print dialog can send real jobs.

When Kestrel asks to reopen an interrupted window, Settings returns to its page, Rover restores its tabs and Schelf restores its browsing history. Closing a window normally discards its session. File dialogs, installation prompts and publisher tools stay closed.

The image uses the Sabine builds for desktop file dialogs and FileManager1. The Adler build can serve these interfaces with `rover --portal-backend` and `rover --file-manager-bus` in a separate session. The native builds need the sibling checkouts at run time for artwork and translations.

Run `bun run check`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` here. To run directly on a desktop with matching Kestrel protocols and schemas, use `cargo run --bin settings`, `cargo run --bin rover` or `cargo run --bin schelf`. Direct launches use your normal desktop settings.
