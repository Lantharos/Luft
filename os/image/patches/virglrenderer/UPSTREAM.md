# Upstream merge request

Submitted to [virgl/virglrenderer](https://gitlab.freedesktop.org/virgl/virglrenderer) as [!1742](https://gitlab.freedesktop.org/virgl/virglrenderer/-/merge_requests/1742), against main after 1.3.0. The code it changes is the same in 1.3.0, so `plain-sync-fences.patch` is the merge request's commit as it is.

## Title

vkr: create queue sync fences without sync_fd export

## Description

The fences behind ring fences are only waited on by the queue sync thread and never exported, but they were created exportable as sync_fd. On the NVIDIA driver, waiting on an exportable fence takes at least 10ms no matter how quickly the GPU signals it, so every ring fence was retired 10ms late and guests waiting on them were capped near 100 fps.

With plain fences, a 1080p clear and readback waited on from a guest drops from 10.3ms to 0.5ms on an RTX 3060 (driver 620.73.04), close to the 0.4ms it takes on the host.
