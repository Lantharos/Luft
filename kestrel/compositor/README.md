# Kestrel compositor

Kestrel runs on its own build of Mutter 51: the upstream release plus an ordered Git patch series. It builds next to the system's Mutter and never replaces it.

| File | Purpose |
| --- | --- |
| `upstream.json` | Upstream repository, release and exact base commit |
| `series` | Patches in the order they apply |
| `patches/` | The patches, in Git format |
| `patches.py` | Prepares, exports, checks and trials the series, lists each patch's upstream status, and tests the sandbox rules and the pointer shake detector |
| `tests/` | The check that the patched Mutter judges sandboxed processes like Luft's services, and the traces the pointer shake detector is tested with |
| `upstream/` | Patches drafted for Mutter upstream, one folder per merge request |
| `build.sh` | Builds and installs the patched Mutter for development |

## Build

Install the build dependencies as [Building Luft](https://docs.luft.computer/developers/building/#what-you-need) says, then from the repository root:

```sh
kestrel/compositor/build.sh
```

| Path | Contents |
| --- | --- |
| `kestrel/run/mutter-source` | Git checkout with the series applied |
| `kestrel/run/compositor-build` | Build directory |
| `kestrel/run/mutter-install` | Installed libraries that development sessions load |

With `KESTREL_MUTTER_CACHE` set to a folder, builds go there under the series' fingerprint and `kestrel/run/mutter-install` links to them, so several checkouts of the same series share one build.

What the patches add, editing them, moving to a new Mutter release and the diagnostics logs are in [The compositor](https://docs.luft.computer/developers/desktop/compositor/). Where each patch stands upstream is in its `Upstream-Status` trailer.

## License

The patches are GPL-2.0-or-later, like Mutter, except Rina's shader in `clutter/clutter/clutter-blur-rina.c`, which is GPL-3.0-or-later like the shader it started from.
