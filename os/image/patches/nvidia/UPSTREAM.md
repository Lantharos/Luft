# Upstream pull request

For [NVIDIA/open-gpu-kernel-modules](https://github.com/NVIDIA/open-gpu-kernel-modules). `keep-mapped-memory-listed.patch` is the commit of [#1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542) as it is, against 620.70.06. It applies to 620.85.02 and 621.73.07 too.

## Keep the VirtualMemory in DevMemoryTable when a DMA mapping insert fails

intermapRegisterDmaMapping() adds a VirtualMemory to the device's DevMemoryTable with its first DMA mapping, and intermapDelDmaMapping() removes it with its last. When inserting the mapping itself failed, the error path removed the object from the table whether or not this call had added it. That insert only fails when it overlaps another mapping, so in practice the object was always one with live mappings. Deleting its last mapping then unlinked a node that was no longer in the tree, which ended in a NULL dereference in btreeUnlink() or in a cycle that the next walk of the table never left, with the driver's locks held.

The patch remembers whether the call added the object and only then removes it.

Reproducer: the script in the pull request runs NVIDIA's own functions in an ordinary program, without a graphics card.

## Refused mappings

The patch makes a refused mapping harmless, but the driver still refuses it, and logs "Failed to insert new mapping node". Partial unmaps that aren't aligned to the mapping's page size are one cause. [#1705](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1705) aligns them.
