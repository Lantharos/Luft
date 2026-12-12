//! The Direct3D device window captures draw into, and copying what changed
//! in a captured picture into the shared memory.

use std::io;
use std::sync::Mutex;

use luft_machines::seamless::Rect;
use windows::Graphics::DirectX::Direct3D11::{IDirect3DDevice, IDirect3DSurface};
use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_HARDWARE;
use windows::Win32::Graphics::Direct3D11::{
    D3D11_BOX, D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_MAP_READ,
    D3D11_MAPPED_SUBRESOURCE, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC, D3D11_USAGE_STAGING,
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Multithread, ID3D11Texture2D,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::IDXGIDevice;
use windows::Win32::System::WinRT::Direct3D11::{
    CreateDirect3D11DeviceFromDXGIDevice, IDirect3DDxgiInterfaceAccess,
};
use windows::core::Interface;

pub struct Graphics {
    device: ID3D11Device,
    context: Mutex<ID3D11DeviceContext>,
    pub winrt: IDirect3DDevice,
}

// SAFETY: the device is multithread-protected and the immediate context is
// only used under its lock.
unsafe impl Send for Graphics {}
unsafe impl Sync for Graphics {}

/// A texture the processor can read, the size of a window's pictures.
pub struct Staging {
    texture: ID3D11Texture2D,
    width: u32,
    height: u32,
}

// SAFETY: the texture is only copied into and read under the context's lock.
unsafe impl Send for Staging {}

pub struct Target<'a> {
    pub bytes: &'a mut [u8],
    pub stride: usize,
}

impl Graphics {
    pub fn new() -> io::Result<Self> {
        let mut device = None;
        let mut context = None;
        // SAFETY: the out parameters are filled in by the call.
        unsafe {
            D3D11CreateDevice(
                None,
                D3D_DRIVER_TYPE_HARDWARE,
                Default::default(),
                D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                None,
                D3D11_SDK_VERSION,
                Some(&mut device),
                None,
                Some(&mut context),
            )?;
        }
        let device: ID3D11Device = device.ok_or_else(|| io::Error::other("No Direct3D device"))?;
        let context = context.ok_or_else(|| io::Error::other("No Direct3D context"))?;
        // SAFETY: plain COM calls on the device just made.
        let winrt = unsafe {
            let _ = device
                .cast::<ID3D11Multithread>()?
                .SetMultithreadProtected(true);
            CreateDirect3D11DeviceFromDXGIDevice(&device.cast::<IDXGIDevice>()?)?
        }
        .cast()?;
        Ok(Self {
            device,
            context: Mutex::new(context),
            winrt,
        })
    }

    fn staging(&self, staging: &mut Option<Staging>, width: u32, height: u32) -> io::Result<()> {
        if staging
            .as_ref()
            .is_some_and(|known| known.width == width && known.height == height)
        {
            return Ok(());
        }
        let description = D3D11_TEXTURE2D_DESC {
            Width: width,
            Height: height,
            MipLevels: 1,
            ArraySize: 1,
            Format: DXGI_FORMAT_B8G8R8A8_UNORM,
            SampleDesc: DXGI_SAMPLE_DESC {
                Count: 1,
                Quality: 0,
            },
            Usage: D3D11_USAGE_STAGING,
            CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
            ..Default::default()
        };
        let mut texture = None;
        // SAFETY: the description is complete and the texture is written by the call.
        unsafe {
            self.device
                .CreateTexture2D(&description, None, Some(&mut texture))?;
        }
        *staging = Some(Staging {
            texture: texture.ok_or_else(|| io::Error::other("No staging texture"))?,
            width,
            height,
        });
        Ok(())
    }

    /// Copies the rectangles of a captured picture into `target`.
    pub fn copy(
        &self,
        surface: &IDirect3DSurface,
        staging: &mut Option<Staging>,
        rects: &[Rect],
        target: Target<'_>,
    ) -> io::Result<()> {
        // SAFETY: the surface is a texture of the capture's device; the
        // mapped rows are read within the picture's size and written within
        // the target, whose stride and size fit the same picture.
        unsafe {
            let texture: ID3D11Texture2D = surface
                .cast::<IDirect3DDxgiInterfaceAccess>()?
                .GetInterface()?;
            let mut description = D3D11_TEXTURE2D_DESC::default();
            texture.GetDesc(&mut description);
            self.staging(staging, description.Width, description.Height)?;
            let staging = &staging.as_ref().expect("made above").texture;
            let context = self.context.lock().unwrap();
            for rect in rects {
                let region = D3D11_BOX {
                    left: rect.x as u32,
                    top: rect.y as u32,
                    front: 0,
                    right: (rect.x + rect.width) as u32,
                    bottom: (rect.y + rect.height) as u32,
                    back: 1,
                };
                context.CopySubresourceRegion(
                    staging,
                    0,
                    rect.x as u32,
                    rect.y as u32,
                    0,
                    &texture,
                    0,
                    Some(&region),
                );
            }
            let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
            context.Map(staging, 0, D3D11_MAP_READ, 0, Some(&mut mapped))?;
            let source = mapped.pData.cast::<u8>();
            let pitch = mapped.RowPitch as usize;
            for rect in rects {
                let row = rect.width as usize * 4;
                for y in rect.y as usize..(rect.y + rect.height) as usize {
                    let from = source.add(y * pitch + rect.x as usize * 4);
                    let to = y * target.stride + rect.x as usize * 4;
                    std::ptr::copy_nonoverlapping(
                        from,
                        target.bytes[to..to + row].as_mut_ptr(),
                        row,
                    );
                }
            }
            context.Unmap(staging, 0);
        }
        Ok(())
    }
}
