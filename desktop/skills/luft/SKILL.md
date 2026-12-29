---
name: luft
description: Inspect or change Luft OS settings, diagnose services and check organization policy with the luft command or its MCP server.
---

Start with `luft --json status`. If `luft` isn't found, you run inside an app installed from a .deb file: use `flatpak-spawn --host luft` instead. Use `luft settings --help` to look up the installed settings catalogue. Check `luft policy` for managed values and `luft logs --help` to select the component involved.

Group related changes in one `luft set` invocation or one MCP propose_changes request. Let the person review system changes. After approval, read the affected values back. A declined review ends that request.

Use `luft history` to identify what changed before suggesting undo. Undo affects the most recent set, which can include unrelated settings.
