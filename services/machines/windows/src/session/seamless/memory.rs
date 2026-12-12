//! The memory the machine shares with the computer running it, mapped into
//! this process through Red Hat's IVSHMEM driver.

use std::ffi::c_void;
use std::io;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};

use windows::Win32::Devices::DeviceAndDriverInstallation::{
    DIGCF_DEVICEINTERFACE, DIGCF_PRESENT, SP_DEVICE_INTERFACE_DATA,
    SP_DEVICE_INTERFACE_DETAIL_DATA_W, SetupDiDestroyDeviceInfoList, SetupDiEnumDeviceInterfaces,
    SetupDiGetClassDevsW, SetupDiGetDeviceInterfaceDetailW,
};
use windows::Win32::Foundation::{GENERIC_READ, GENERIC_WRITE, HANDLE};
use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
};
use windows::Win32::System::IO::DeviceIoControl;
use windows::core::{GUID, PCWSTR};

const INTERFACE: GUID = GUID::from_u128(0xdf576976_569d_4672_95a0_f57e4ea0b210);
const REQUEST_MMAP: u32 = (0x22 << 16) | (0x802 << 2);
const CACHED: u8 = 1;

#[repr(C)]
struct Mapping {
    peer: u16,
    size: u64,
    pointer: *mut c_void,
    vectors: u16,
}

pub struct Memory {
    _device: OwnedHandle,
    base: *mut u8,
    pub size: u64,
}

// SAFETY: the mapping stays valid while the device handle is open, and each
// window's pictures are only written by whoever holds its capture's lock.
unsafe impl Send for Memory {}
unsafe impl Sync for Memory {}

fn path() -> io::Result<Vec<u16>> {
    // SAFETY: the device list is destroyed before returning, and the detail
    // buffer is as large as SetupDi asked for and aligned for the struct.
    unsafe {
        let devices = SetupDiGetClassDevsW(
            Some(&INTERFACE),
            PCWSTR::null(),
            None,
            DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
        )?;
        let mut interface = SP_DEVICE_INTERFACE_DATA {
            cbSize: size_of::<SP_DEVICE_INTERFACE_DATA>() as u32,
            ..Default::default()
        };
        let found = SetupDiEnumDeviceInterfaces(devices, None, &INTERFACE, 0, &mut interface);
        let mut needed = 0;
        let _ =
            SetupDiGetDeviceInterfaceDetailW(devices, &interface, None, 0, Some(&mut needed), None);
        let mut buffer = vec![0u32; needed.div_ceil(4) as usize + 1];
        let detail = buffer
            .as_mut_ptr()
            .cast::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>();
        (*detail).cbSize = size_of::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>() as u32;
        let described = found.and_then(|()| {
            SetupDiGetDeviceInterfaceDetailW(devices, &interface, Some(detail), needed, None, None)
        });
        let _ = SetupDiDestroyDeviceInfoList(devices);
        described.map_err(|_| io::Error::other("The shared memory device isn't there"))?;
        let name = (&raw const (*detail).DevicePath).cast::<u16>();
        let length = (0..).take_while(|at| *name.add(*at) != 0).count();
        Ok(std::slice::from_raw_parts(name, length + 1).to_vec())
    }
}

impl Memory {
    pub fn open() -> io::Result<Self> {
        let path = path()?;
        let cache = CACHED;
        let mut mapping = Mapping {
            peer: 0,
            size: 0,
            pointer: std::ptr::null_mut(),
            vectors: 0,
        };
        // SAFETY: the path is NUL-terminated, the handle is owned right
        // away, and the request and answer buffers match what the driver
        // reads and writes.
        unsafe {
            let device = CreateFileW(
                PCWSTR(path.as_ptr()),
                (GENERIC_READ | GENERIC_WRITE).0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                None,
            )?;
            let device = OwnedHandle::from_raw_handle(device.0);
            DeviceIoControl(
                HANDLE(device.as_raw_handle()),
                REQUEST_MMAP,
                Some((&raw const cache).cast()),
                1,
                Some((&raw mut mapping).cast()),
                size_of::<Mapping>() as u32,
                None,
                None,
            )?;
            Ok(Self {
                _device: device,
                base: mapping.pointer.cast(),
                size: mapping.size,
            })
        }
    }

    /// The bytes of a picture, for the one capture that owns them.
    #[allow(clippy::mut_from_ref)]
    pub fn bytes(&self, offset: u64, length: u64) -> &mut [u8] {
        assert!(offset + length <= self.size);
        // SAFETY: the range is inside the mapping, and the room allocator
        // gives each range to one capture only.
        unsafe { std::slice::from_raw_parts_mut(self.base.add(offset as usize), length as usize) }
    }
}
