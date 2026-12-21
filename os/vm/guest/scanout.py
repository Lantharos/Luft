import ctypes as c
import errno
import mmap
import os
import shutil
import subprocess
import struct
import sys
import tempfile
import zlib
from pathlib import Path

def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def png(rgba, width, height, stride):
    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    pixels = memoryview(rgba)
    rows = b"".join(b"\0" + pixels[y:y + 4 * width] for y in range(0, stride * height, stride))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
            chunk(b"IDAT", zlib.compress(rows, level=1)) + chunk(b"IEND", b""))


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


def read_pixels(fd, offset, size):
    try:
        with mmap.mmap(fd, size, access=mmap.ACCESS_READ) as pixels:
            return bytearray(pixels[offset:])
    except OSError as error:
        if error.errno != errno.EINVAL:
            raise

    with tempfile.TemporaryDirectory(dir="/root") as folder:
        reader = Path(folder) / "readback"
        shutil.copyfile("/sys/firmware/qemu_fw_cfg/by_name/opt/luft/readback/raw", reader)
        reader.chmod(0o700)
        pixels = subprocess.check_output([reader, str(fd), str(size)], pass_fds=(fd,))
        return bytearray(pixels[offset:])


def screenshot(card):
    frame = scanout(card)
    if frame.format.to_bytes(4, "little") not in (b"XR24", b"AR24"):
        raise RuntimeError(f"Unexpected display format {frame.format:#x}")
    fd = c.c_int()
    if drm.drmPrimeHandleToFD(card, frame.handles[0], os.O_CLOEXEC, c.byref(fd)):
        raise OSError(c.get_errno(), "Cannot export display buffer")
    offset, stride = frame.offsets[0], frame.pitches[0]
    rgba = read_pixels(fd.value, offset, offset + stride * frame.height)
    os.close(fd.value)
    rgba[0::4], rgba[2::4] = rgba[2::4], rgba[0::4]
    rgba[3::4] = b"\xff" * (len(rgba) // 4)
    return png(rgba, frame.width, frame.height, stride)


with next(Path("/dev/dri").glob("card*")).open("rb+") as device:
    if drm.drmIsMaster(device.fileno()) and drm.drmDropMaster(device.fileno()):
        raise OSError(c.get_errno(), "Cannot release display control")
    frame = screenshot(device.fileno())
sys.stdout.buffer.write(frame)
