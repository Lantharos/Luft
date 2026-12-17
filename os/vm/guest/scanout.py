import ctypes as c
import mmap
import os
from pathlib import Path

import gi

gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf, GLib


class Resources(c.Structure):
    _fields_ = [("framebuffers", c.c_int), ("ids", c.POINTER(c.c_uint32)),
                ("count", c.c_int), ("crtcs", c.POINTER(c.c_uint32))]


class Crtc(c.Structure):
    _fields_ = [("id", c.c_uint32), ("framebuffer", c.c_uint32)]


class Framebuffer(c.Structure):
    _fields_ = [
        ("id", c.c_uint32), ("width", c.c_uint32), ("height", c.c_uint32),
        ("format", c.c_uint32), ("modifier", c.c_uint64), ("flags", c.c_uint32),
        ("handles", c.c_uint32 * 4), ("pitches", c.c_uint32 * 4), ("offsets", c.c_uint32 * 4),
    ]


drm = c.CDLL("libdrm.so.2", use_errno=True)
drm.drmModeGetResources.restype = c.POINTER(Resources)
drm.drmModeGetCrtc.restype = c.POINTER(Crtc)
drm.drmModeGetFB2.restype = c.POINTER(Framebuffer)


def scanout(card):
    resources = drm.drmModeGetResources(card).contents
    for index in range(resources.count):
        crtc = drm.drmModeGetCrtc(card, resources.crtcs[index]).contents
        if crtc.framebuffer:
            return drm.drmModeGetFB2(card, crtc.framebuffer).contents
    raise RuntimeError("No active display")


def screenshot(card):
    frame = scanout(card)
    if frame.format.to_bytes(4, "little") not in (b"XR24", b"AR24"):
        raise RuntimeError(f"Unexpected display format {frame.format:#x}")
    fd = c.c_int()
    if drm.drmPrimeHandleToFD(card, frame.handles[0], os.O_CLOEXEC, c.byref(fd)):
        raise OSError(c.get_errno(), "Cannot export display buffer")
    offset, stride = frame.offsets[0], frame.pitches[0]
    with mmap.mmap(fd.value, offset + stride * frame.height, access=mmap.ACCESS_READ) as pixels:
        rgba = bytearray(pixels[offset:])
    os.close(fd.value)
    rgba[0::4], rgba[2::4] = rgba[2::4], rgba[0::4]
    rgba[3::4] = b"\xff" * (len(rgba) // 4)
    image = GdkPixbuf.Pixbuf.new_from_bytes(GLib.Bytes.new(rgba), GdkPixbuf.Colorspace.RGB, True, 8,
                                          frame.width, frame.height, stride)
    return image.save_to_bufferv("png", [], [])[1]


with next(Path("/dev/dri").glob("card*")).open("rb+") as device:
    frame = screenshot(device.fileno())
with open('/dev/virtio-ports/luft.scanout', 'wb') as port:
    port.write(frame)
print(len(frame))
