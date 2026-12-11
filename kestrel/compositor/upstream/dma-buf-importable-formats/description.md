# wayland/dma-buf: Only advertise formats and modifiers that import

Based on main at fda760c.

## Description

Mutter imports every dma-buf plane as an EGLImage bound to `GL_TEXTURE_2D`. Formats sampled through a multi-plane texture, such as NV12, are imported plane by plane in the planes' own formats (R8 and GR88 for NV12). The format table sent through `zwp_linux_dmabuf_v1` doesn't follow either rule: it lists every modifier `eglQueryDmaBufModifiersEXT` returns, including the ones it flags as external only, which EGL_EXT_image_dma_buf_import_modifiers only allows to be bound to `GL_TEXTURE_EXTERNAL_OES`, and every multi-plane format whether or not EGL imports its plane formats.

On NVIDIA's driver both go wrong:

- `DRM_FORMAT_MOD_LINEAR` is external only for XRGB8888, ARGB8888 and the other RGB formats. A client that allocates a linear buffer gets `failed` for every `zwp_linux_buffer_params_v1.create`, because `glEGLImageTargetTexture2DOES (GL_TEXTURE_2D, …)` returns `GL_INVALID_OPERATION`.
- GR88 isn't importable at all, so NV12 buffers, the ones video players hand over from hardware decoding, fail with every modifier.

This advertises a multi-plane format only when EGL lists each of its plane formats, and a modifier only when every format Mutter binds for it supports that modifier without it being external only. Clients then fall back to formats the compositor can import, as mpv, GStreamer and Firefox already do.

On Mesa nothing changes: RGB formats report no external-only modifiers, and while NV12 itself is external only on most drivers, its R8 and GR88 planes import with the same modifiers, so NV12 and the other YUV formats stay advertised. The only modifiers this can drop there are ones the per-plane import already refused. Screen casting, image copy capture and the blit path already filter with `COGL_DRM_MODIFIER_FILTER_NOT_EXTERNAL_ONLY`; this brings the Wayland table in line with them.

Sampling external-only images through `samplerExternalOES` would make linear buffers and NV12 usable on NVIDIA, but Cogl has no external texture support, so that is a much larger change.

## Testing

On an RTX 3060 with the 620.73.04 driver, a client that binds `zwp_linux_dmabuf_v1` v3, allocates a 64×64 buffer with GBM for LINEAR and for one tiled modifier of each advertised format, and calls `create`:

| | XRGB8888/ARGB8888 LINEAR | XRGB8888/ARGB8888 tiled | NV12 |
| --- | --- | --- | --- |
| Before | offered, failed | created | offered, failed with every modifier |
| After | not offered | created | not offered |

There is no AMD or Intel GPU here; on Mesa, the change only drops modifiers that already failed to import.
