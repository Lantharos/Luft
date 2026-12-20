---
name: tandem
description: Launch, visually inspect and interact with desktop apps on Luft. Use for UI development, screenshots and checking rendered changes.
---

Use the harness browser integration for web tabs when available. For desktop apps, use Tandem's MCP tools or the CLI.

Launch the build on its own hidden display. Pass the executable and arguments separately. The program runs with your account's file access. A private display only separates windows and input.

```sh
h=$(tandem run --wait-window -- ./target/debug/example)
tandem observe "$h"
```

Open the PNG at the returned image path. MCP observe returns the image directly. Check alignment, clipping, spacing and text against the surrounding interface. Capture the original state before edits, repeat the same interaction on the updated build and show both images for visual changes.

Use coordinates in screenshot pixels. Use `tandem move` to check hover, `tandem key "$h" tab` to check keyboard focus and `tandem capture "$h"` to verify the result. Reobserve after navigation or opening a menu. Try a second launch with `--size 800x600` for narrow layouts. Window metadata alone cannot verify appearance.

Stop each program you started with `tandem stop "$h"` when finished. Use an existing window only when the task calls for it. Respect declined requests and leave authentication to the user.
