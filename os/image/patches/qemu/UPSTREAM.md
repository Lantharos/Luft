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

## physmem: discard private mappings of read-only files

`private-readonly-discard.patch`

ram_block_discard_range() punched a hole in the file under a private mapping, and failed for a file opened read-only. A VM whose memory is a private mapping of a read-only snapshot, which several VMs start from, could then never give pages back through virtio-balloon or free page reporting. For a private mapping of a read-only file, MADV_DONTNEED alone drops the VM's private copy, and the page reads as the file's contents again.

Reproducer: `-object memory-backend-file,mem-path=snapshot,share=off,readonly=on,rom=off` with `virtio-balloon-pci,free-page-reporting=on`, then free memory in the guest. QEMU reports that discarding RAM failed.

## migration: skip holes in shared memory files

`migrate-skip-holes.patch`

Precopy and mapped-ram read every page of RAM not excluded by a RamDiscardManager. For a sparse shared memfd that read faulted in every hole, so saving a VM grew it to the full RAM size. The patch clears holes found with SEEK_DATA and SEEK_HOLE from the dirty bitmap at setup, the way discarded ranges are cleared. Holes read as zero and a destination starts zeroed; later writes are caught by dirty logging as usual.

Reproducer: `-object memory-backend-memfd,share=on,size=32G` with a guest using a few GB, then `migrate file:state` with the VM paused, watching the memfd's resident size.
