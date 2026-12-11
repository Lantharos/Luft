# wayland/dma-buf: Don't advertise external-only modifiers

Based on main at fda760c.

## Description

Mutter imports every dma-buf plane as an EGLImage bound to `GL_TEXTURE_2D`, but the format table it sends through `zwp_linux_dmabuf_v1` lists every modifier `eglQueryDmaBufModifiersEXT` returns, including the ones it flags as external only. EGL_EXT_image_dma_buf_import_modifiers only allows those to be bound to `GL_TEXTURE_EXTERNAL_OES`.

NVIDIA's driver reports `DRM_FORMAT_MOD_LINEAR` as external only for XRGB8888, ARGB8888 and its other RGB formats. A client that allocates a linear buffer, which is what GBM and Vulkan clients do when they ask for `GBM_BO_USE_LINEAR` or linear tiling, gets `failed` for every `zwp_linux_buffer_params_v1.create`, because `glEGLImageTargetTexture2DOES (GL_TEXTURE_2D, …)` returns `GL_INVALID_OPERATION`. Binding the same image to `GL_TEXTURE_EXTERNAL_OES` works.

This skips modifiers EGL reports as external only for the format Mutter actually binds:

- single-plane formats: the format itself
- formats sampled through a multi-plane texture, such as NV12: each plane's format (R8, GR88, …), since those formats are never bound as themselves. Mesa reports NV12 as external only on most drivers, but its planes not, so NV12 and the other YUV formats stay advertised as before.

On Mesa, RGB formats report no external-only modifiers, so the table there is unchanged. Screen casting, image copy capture and the blit path already filter with `COGL_DRM_MODIFIER_FILTER_NOT_EXTERNAL_ONLY`; this brings the Wayland table in line with them.

Sampling external-only images through `samplerExternalOES` would keep linear buffers usable on NVIDIA, but Cogl has no external texture support, so that is a much larger change. Clients still find the tiled modifiers NVIDIA can sample, which are also the ones it scans out and renders to fastest.

## Testing

On an RTX 3060 with the 620.73.04 driver, a client that binds `zwp_linux_dmabuf_v1` v3, allocates a 64×64 buffer of each advertised XRGB8888/ARGB8888 modifier with GBM and calls `create`:

| | LINEAR offered | LINEAR import | Tiled import |
| --- | --- | --- | --- |
| Before | yes | failed | created |
| After | no | | created |

There is no AMD or Intel GPU here; on Mesa, the change only drops modifiers that `glEGLImageTargetTexture2DOES` already refused.
