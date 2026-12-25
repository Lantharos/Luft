# libusbmuxd patches

The image build rebuilds Fedora's libusbmuxd package with this patch ([`parts/stages/rebuild.sh`](../../parts/stages/rebuild.sh)), from the source of the newest version in Fedora's repositories. The volume monitor that finds iPhones for Rover uses it, and runs in every session.

| Patch | Why |
| --- | --- |
| `wait-for-the-socket.patch` | With no iPhone connected, the library looked once a second whether usbmuxd had started. It already gets an event when the socket appears, so it waits for that instead |

The patch is against libusbmuxd 2.1.1. Upstream [waits without a timeout](https://github.com/libimobiledevice/libusbmuxd/commit/68779a6f0571a3486e329d2e55949b0eb0720af8) too, so the release after 2.1.1 needs no patch.
