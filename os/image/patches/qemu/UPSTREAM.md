# Upstream patches

For [qemu-project/qemu](https://gitlab.com/qemu-project/qemu), sent to qemu-devel with the virtio-gpu and UI maintainers copied. Each patch file is the commit as it would be sent.

## virtio-gpu-gl: reset scanouts from the main loop

`reset-scanouts-in-main-loop.patch`

virtio_gpu_gl_reset() replaced the scanouts wherever the reset ran: on a vCPU thread when the guest resets the device, where no GL context is current, or on the main loop with whatever context virgl left current. With `-display dbus,gl=on` and a client attached, dbus_gl_gfx_switch() then created the placeholder surface's texture without a usable context, glGenTextures() returned 0 and dbus_scanout_texture() aborted on assert(tex_id).

Reproducer: a Windows guest with virtio-vga-gl (venus, blob) and a D-Bus display client, then disable the display adapter in Device Manager, or reboot the guest.

## ui/dbus: take screendumps of GL texture scanouts

`screendump-gl-scanouts.patch`

screendump only read the console's surface, which a GL scanout leaves without one, so it failed with "no surface" while a virtio-gpu-gl guest drew its screen with the GPU. A client can't work around it with a second D-Bus display connection in p2p mode, because QEMU moves its objects to the newest peer. The patch lets a display's GL context read a texture scanout back, and the D-Bus display reads it in QEMU's own EGL context, restoring the renderer's context afterwards.

Reproducer: a guest with virtio-vga-gl and `-display dbus,p2p=yes,gl=on`, then `screendump` over QMP once the guest's driver has set a GL scanout.
