---
title: The luft command
description: Change settings, look after updates, read logs and build extensions from a terminal, or let an AI agent do it with your approval.
sidebar:
  order: 9
asks:
  - luft command
  - change settings from terminal
  - { ask: undo a setting change, to: putting-changes-back }
  - { ask: luft report, to: logs-and-bug-reports, shared: true }
  - { ask: mcp server, to: ai-agents }
  - { ask: ai agent, to: ai-agents }
  - { ask: virtual machine from terminal, to: virtual-machines }
---

`luft` is Luft's command line. It reads and changes preferences by the names you see in Settings, looks after updates, shows logs, gathers a bug report and helps you build extensions. Run it in [Terminal](/apps/terminal/) or any terminal. Use `luft --help` or `luft <command> --help` for more.

```sh
luft status
luft settings list --page appearance/taskbar
luft set appearance.style=dark taskbar.bottom.size=56
```

## Settings

`luft settings list` shows every setting luft knows, with its id, its name in Settings and what it is now. `luft settings describe appearance.style` says what values it takes and where it is in Settings. Name a setting by its id or by the name Settings shows, in quotes when it has spaces. Each edge of the taskbar has its own, such as `taskbar.top.look`:

```sh
luft settings get "Release channel"
luft set "Repeat keys=off" keyboard.repeat-delay=400
```

`luft apply changes.json` takes the same changes from a file, as an object of setting and value, and `luft apply -` reads them from standard input:

```json
{ "appearance.style": "dark", "taskbar.bottom.auto-hide": "windows", "power.screen-off": 300 }
```

Every change in one command is checked first. If one setting or value is wrong, nothing changes.

### Changes you approve on the screen

Most settings, like the style or the taskbar, are yours to change, so luft changes them right away. A few belong to the whole computer, the same ones Settings asks an administrator's password for: Developer tools, holding back USB devices while locked, the release channel, how often Luft looks for updates and whether it downloads them, the time zone and setting the time automatically.

When a set of changes includes one of those, Luft shows the whole set on the screen in one window: every setting, what it is now and what it becomes, the warning Settings would show, and the program that asked. Nothing changes until you choose **Change**, and an administrator's password follows. **Don't change** leaves everything as it was. The window only appears while the screen is unlocked, one at a time, and only for the real `luft` that comes with Luft, so no other program can show it, fake it or change what it lists after you've seen it.

Some things stay in Settings, where it can explain them properly: online accounts, the login screen, remote login, encryption and recovery keys, Luft Keyring, the firewall and running an extension from its folder. luft says where to find them.

### Putting changes back

`luft undo` puts back the last change made through luft, exactly as it was, including settings that had never been changed before. Putting back a setting that needed your approval asks again. `luft history` shows what was changed through luft, when, and which program asked.

## Updates

| Command | Does |
| --- | --- |
| `luft update` | Looks for an update and says what it brings |
| `luft update download` | Downloads it, ready to install at the next restart |
| `luft update install` | Asks to restart, which installs it once you confirm |
| `luft update rollback` | Starts the previous version at the next restart, after an administrator's password |
| `luft channel` | Shows whether you get stable or nightly versions |
| `luft channel stable` | Moves to stable versions, after you approve it on the screen |

## Agent skills

`luft skills list` shows the skills installed in `/usr/share/luft/skills`. `luft skills enable tandem` makes the visual testing guide available to your agents, and `luft skills disable tandem` takes it away again. It links the guide into `~/.agents/skills`, which Codex, Antigravity and many others read, `~/.claude/skills` for Claude and `~/.gemini/config/skills` for the Antigravity IDE. An agent's own skill with the same name is never replaced. These commands only change which instructions an agent can discover.

The other guides are `luft` for system settings and diagnostics, `luft-development` for working on the OS and `luft-design` for desktop interfaces. To give an agent visual tools, configure [Tandem](/inside/desktop/kestrel/#tandem) as a separate MCP server.

## Developer tools

`luft developer on` and `luft developer off` turn Developer tools on and off, after you approve it on the screen.

## Logs and bug reports

`luft logs kestrel` shows the desktop's log, and `luft logs updater`, `keyring`, `firewall`, `trust`, `crashes` and the other parts `luft logs --help` lists show theirs. `--follow` keeps showing new lines, `--since "10 min ago"` only the recent ones.

`luft report` saves one text file in your home folder with what helps find a problem: the version of Luft, the hardware by kind, recent crashes and the logs of Luft's parts since the computer started. The names of the people with an account here, your computer's name, email addresses and paths in your home folder are taken out. Nothing is sent: look it over, then attach it to your report on [GitHub](https://github.com/Lantharos/Luft/issues).

## Extensions

| Command | Does |
| --- | --- |
| `luft extension new com.example.Weather` | Makes a new extension that runs as it is |
| `luft extension check` | Checks the manifest and files the way Luft reads them |
| `luft extension reload com.example.Weather` | Loads it again after a change |
| `luft extension logs com.example.Weather` | Shows what it and the desktop logged about it |
| `luft extension pack` | Packs it the way Schelf takes it |
| `luft extension run-in-luft` | Opens it in Settings, where you can run it inside the desktop with Developer tools on |

See [Writing an extension](/build/extensions/getting-started/) for what goes into one.

## Virtual machines

`luft machines` makes and drives the same virtual machines Terrarium shows.

```sh
luft machines create --image localhost/luft:45 --start
luft machines exec "Luft Build" -- systemctl --failed
luft machines screenshot "Luft Build" -o screen.png
luft machines sleep "Luft Build"
```

| Command | Does |
| --- | --- |
| `luft machines list` | Shows every machine, who it belongs to and what it's running |
| `luft machines create` | Makes a machine: Luft from `nightly`, `stable` or a local image, `--kind windows`, which downloads and installs Windows 11 by itself, or `--kind disc` with `--disc` |
| `luft machines start`, `stop`, `sleep`, `pause`, `resume`, `restart` | Run a machine; a sleeping one wakes where it was |
| `luft machines snapshot`, `restore`, `fork`, `delete` | Keep, go back to, copy and delete machines; `fork --snapshot` copies one as it was in a snapshot |
| `luft machines exec`, `cp` | Run commands in a Luft or Windows machine and copy files in and out, as `MACHINE:/path` |
| `luft machines apps`, `launch` | List the apps in a Windows machine and open one |
| `luft machines seamless` | Opens a Windows machine's apps as windows of the desktop with `on`, and stops with `off` |
| `luft machines screenshot`, `type`, `key`, `click`, `move` | See and use its screen, keyboard and pointer |
| `luft machines wait-ready` | Waits until the machine's desktop is up |

Machines made from a terminal belong to the program that ran luft, and Terrarium shows them under that name. Doing anything but starting or snapshotting one of your own machines asks you on the screen first.

## Your organization's policy

On a computer an organization looks after, `luft policy` shows every setting its [policy](/organizations/policy/) decides and the file that decides it, and `luft policy check 10-updates.toml` checks a policy file before you add it, naming every key Luft doesn't know and every value of the wrong kind. `luft org` says which organization the computer belongs to, `luft org join` and `luft org leave` join and leave one, and the rest of `luft org`, signing files and changing keys among them, is for [running your own](/organizations/joining/).

## Scripts

Every command takes `--json` and prints its answer as JSON. The exit code says how it went:

| Code | Means |
| --- | --- |
| 0 | Done |
| 1 | Something went wrong, such as a service that answered with an error |
| 2 | The command line wasn't understood |
| 3 | A setting, value or file isn't one luft takes; nothing changed |
| 4 | The changes were declined on the screen, or the password wasn't given |
| 5 | Something needed isn't there right now, such as the desktop, or another review is open |
| 6 | Only Settings can do this, and luft said where |
| 7 | Your organization decides this setting; nothing changed |

`luft completions bash`, `zsh` and `fish` print completions; Luft already has them installed for all three.

## AI agents

`luft mcp` offers the same commands to AI agents through the Model Context Protocol. Point your agent at it as a local server that runs `luft mcp`. For example, in an agent that reads its servers from a JSON file:

```json
{ "mcpServers": { "luft": { "command": "luft", "args": ["mcp"] } } }
```

Then ask it for what you want, such as "make the taskbar hide when a window touches it and move me to the stable channel". The agent reads what Luft has, sends every change in one request, and anything that needs your approval shows up on your screen as one window listing all of it. The agent can't approve it, skip it or change what it lists, and a declined review stays declined. It can read your settings, Luft's version and its logs, and put back what it changed with `luft undo`, which also asks you again for anything that needed your approval.

Agents can also make virtual machines, such as one running the Luft image they just built, and work in them: run commands, see the screen and type. Their machines show in Terrarium under their name, where you can watch them and take one over. Anything they do to your own machines waits for your approval.

Tandem pauses access while a system prompt is open. Review the request yourself before approving it.
