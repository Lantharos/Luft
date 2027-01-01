# Upstream pull requests

For [NVIDIA/open-gpu-kernel-modules](https://github.com/NVIDIA/open-gpu-kernel-modules). `keep-mapped-memory-listed.patch` is the commit of [#1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542) as it is, against 620.70.06. It applies to 620.85.02 and 621.73.07 too. `allow-scattered-atomic-state.patch` is the commit of [#1525](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1525) as it is, and applies to both as well.

## Allow a vmalloc fallback for the atomic state

nv_drm_atomic_state_alloc() allocates the whole atomic state with kzalloc(), for every atomic commit. The state embeds NvKmsKapiRequestedModeSetConfig, which makes it larger than 16 KiB, so the allocation is order 3. With GFP_KERNEL such an allocation isn't allowed to fail quietly: when memory is fragmented and compaction finds no block, the kernel invokes the OOM killer, with gigabytes still available. [#1516](https://github.com/NVIDIA/open-gpu-kernel-modules/issues/1516) has reports from several compositors.

The patch uses kvzalloc() and kvfree(). The state is only read by the CPU, so it doesn't have to be physically contiguous.

## Keep the VirtualMemory in DevMemoryTable when a DMA mapping insert fails

intermapRegisterDmaMapping() adds a VirtualMemory to the device's DevMemoryTable with its first DMA mapping, and intermapDelDmaMapping() removes it with its last. When inserting the mapping itself failed, the error path removed the object from the table whether or not this call had added it. That insert only fails when it overlaps another mapping, so in practice the object was always one with live mappings. Deleting its last mapping then unlinked a node that was no longer in the tree, which ended in a NULL dereference in btreeUnlink() or in a cycle that the next walk of the table never left, with the driver's locks held.

The patch remembers whether the call added the object and only then removes it.

Reproducer: the script in the pull request runs NVIDIA's own functions in an ordinary program, without a graphics card.

## Refused mappings

The patch makes a refused mapping harmless, but the driver still refuses it, and logs "Failed to insert new mapping node". Partial unmaps that aren't aligned to the mapping's page size are one cause. [#1705](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1705) aligns them.

## Refuse noncontiguous video memory for display surfaces

`refuse-split-screen-buffers.patch`, against 620.85.02. It applies to 621.73.07 too.

The display is given the physical address of a surface's first page and a size, so it scans out whatever follows that page. ValidateSurfaceAllocation() checks that a surface is in video memory and large enough, but not that it's contiguous. nvidia-drm therefore creates a framebuffer from any dma-buf with a displayable modifier, and both a TEST_ONLY commit and the real one succeed. Xwayland allocates window pixmaps without GBM_BO_USE_SCANOUT, and Vulkan allocates exported images as noncontiguous memory, so a compositor that puts such a fullscreen buffer on the primary plane can show other video memory. Nothing in user space can tell such a buffer from a good one.

The patch adds a surface info index that says whether the memory is contiguous, for kernel clients only, and has ValidateSurfaceAllocation() refuse a display surface that isn't. It uses memdescCheckContiguity(), which compares the pages themselves, so memory that was allocated as noncontiguous but ended up in one run is still accepted.

To reproduce it, play a fullscreen video in a Chromium app on Xwayland, in a compositor with direct scanout, with video memory fragmented.
