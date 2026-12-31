# Ghostty

`build.sh` builds `libghostty-vt`, the terminal inside [Ghostty](https://ghostty.org), for [Terminal](../../apps/system/terminal). It downloads that release and the Zig compiler it needs, checks both, and leaves a static library in `out` that shows only Ghostty's own functions, so it links next to V8.

Run it once before building `apps/native`, and again after changing the versions at the top. It does nothing while `out` is up to date.
