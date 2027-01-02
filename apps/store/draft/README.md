# Draft

Draft is Luft's text and code editor: syntax highlighting for over a hundred languages, multiple cursors, a command palette and a Markdown preview, with your open files and unsaved changes back on the next start. Using it is described in [the docs](https://docs.luft.computer/apps/draft/).

## Build and run

Draft is built with [Adler](https://github.com/Lantharos/Adler), which goes next to Luft with Kontur, Kestrel and Sabine, as [Building Luft](https://docs.luft.computer/inside/building/#apps) says. From this folder, `adler dev` runs it and `adler check` looks for mistakes.

| Folder in `app` | Holds |
| --- | --- |
| `workspace` | Tabs, and opening, saving and closing files |
| `folder` | The files of a folder in the sidebar |
| `editor` | The text, its find bar, and what a file is written in |
| `reader` | The way Markdown reads |
| `palette` | Commands, shortcuts and finding files |
| `preferences` | The Preferences dialog |

| Folder in `src` | Holds |
| --- | --- |
| `documents` | Open files: reading, writing, watching, encodings, and bringing back tabs and unsaved changes |
| `folder` | Listing and searching the files of a folder |
| `code` | Languages, highlighting and reading Markdown |
