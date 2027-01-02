# Terminal

Terminal is Luft's terminal: tabs and split panes, jumping between prompts, pictures, a notification when a long command finishes in the background, and colours that follow the wallpaper. Using it is described in [the docs](https://docs.luft.computer/apps/terminal/).

## Build and run

The interface and its backend are in `adler`. [`apps/native`](../../native) builds them with [Ghostty's terminal](../../../packages/ghostty):

```sh
../../../packages/ghostty/build.sh
cd ../../native
bun install
bun run preview terminal
```

| Folder in `adler` | Holds |
| --- | --- |
| `backend` | The Rust side: what the interface can ask for, settings, colours, links and notifications |
| `backend/session` | The terminals that are open, and the shells running in them |
| `backend/engine` | One terminal: what it shows, and what keys, the mouse and the shell do to it |
| `backend/shell` | Starting shells, with prompt hooks for bash and zsh that leave their configuration files alone |
| `pane` | A terminal in the window, its find bar and the command on top |
| `workspace` | Tabs, split panes and shortcuts |
| `preferences` | The Preferences dialog |

| Option | Effect |
| --- | --- |
| `--working-directory DIR` | Start in `DIR` |
| `-e`, `-x`, `--` | Run everything after it instead of your shell |

When Terminal is already running, these open a new tab in its window.
