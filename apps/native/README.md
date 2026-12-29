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

The apps embed their Fluent catalogs at build time. Use `LUFT_LOCALE=de bun run preview settings` to try German or `LUFT_LOCALE=en-XA` to check text expansion. Missing messages use English.

Each preview opens in nested Kestrel with an in-memory settings backend. System and software changes are disabled there. **Rover works on real files**, including when you use the preview command. Use a scratch folder to try file operations. Launchers and links also open real apps.

- Settings opens on Home. Settings links reuse the current window. Opening a local `.luft-theme` file brings up its installation prompt in Themes. Click a tile to open its page, or press Ctrl+F to search by page or setting. Try `bun run preview settings system` to see the computer’s hardware and update status, or `bun run preview settings sound/custom` for the sound library. In Appearance, try Wallpaper, Lock screen, Colors and Themes. In Devices, choose an illustration to open its controls. Pen appears when the computer has a built-in or connected pen tablet. Sidebar icons follow the desktop accent. Network and power controls depend on your hardware. Use Alt+Left and Alt+Right to move through your history. Accessibility controls how much motion you see.
- Rover opens folders from other apps in new tabs in the current window. Type the start of a filename to select it. In Rover, drag files or folders into the space above the drives to pin them. Drag places to reorder them or right-click to hide or restore one. Drag across empty space to select files. Hold Ctrl to add to a selection. Ctrl+L edits the location. Tab and Shift+Tab cycle through matching folders. Ctrl+T opens a tab. Ctrl+1, Ctrl+2 and Ctrl+3 switch between list, grid and columns. Ctrl+Plus and Ctrl+Minus change the thumbnail size. Ctrl+F searches the current folder and its subfolders. Open a filter and use the arrow keys and Enter to choose a kind, date or size, with or without typing a name. Use **Look inside files** to include text matches. The folder button beside a result selects it in its containing folder. Remote and virtual locations filter the current view. The inspector uses the same file colours as the grid. Properties counts the contents of selected folders in the background. You can keep browsing during file transfers. Use Space to preview a selection or F2 to rename it. Choose Connect to server from More (⋯), or enter the address with Ctrl+L. Undo history for file operations lasts until the window closes. Permanent deletion, remote operations and moves across filesystems are outside that history.
- Schelf shows featured apps in each category and puts exact name matches first in search. Installed separates apps, packages and extensions. Choose More (⋯) beside an app to open it, review updates or remove it. The layers button opens Software sources. **Update all** starts eligible updates immediately. Progress appears on the action itself and moves to the sidebar when you scroll away or leave the page. The product page shows **Install** when a compatible release is available. Select an installed app to see its source, version and removal options. The preview reads the system channel and disables installation and removal. Pass installer paths after `schelf` to review each file in its own window. Parcel shows the app name and where the file came from. Choose **Details** for package metadata and permissions. Store links open in the existing store window. A direct launch can install, remove and update software, manage permissions and sources, and sign in to the store. Publishers can select their name to switch to their projects, manage releases and invitations, and view statistics for each project. Back to the store restores the previous store page.

In Rover’s Quick Look, use Up and Down to move between files. Page Up and Page Down turn pages. Use + and − to zoom a picture or PDF, then drag to pan. During audio and video playback, K pauses or resumes, M toggles mute and Left or Right skips five seconds. Press Space again to close. To print, select one or more local pictures, text files or PDFs and choose **Print** from the context menu. The system print dialog can send real jobs.

When Kestrel asks to reopen an interrupted window, Settings returns to its page, Rover restores its tabs and Schelf restores its browsing history. Closing a window normally discards its session. File dialogs, installation prompts and publisher tools stay closed.

The image uses the Sabine builds for desktop file dialogs and FileManager1. The Adler build can serve these interfaces with `rover --portal-backend` and `rover --file-manager-bus` in a separate session. In the file picker, use Ctrl+L to edit the path, Ctrl+1, Ctrl+2 and Ctrl+3 to switch views, and Space for Quick Look. The build embeds Mochi icons, translations and Schelf’s Discover collection. Schelf caches bundled artwork as it appears on screen.

Run `bun run check`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` here. To run directly on a desktop with matching Kestrel protocols and schemas, use `cargo run --bin settings`, `cargo run --bin rover` or `cargo run --bin schelf`. Direct launches use your normal desktop settings.
