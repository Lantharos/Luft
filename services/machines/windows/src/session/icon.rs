//! An app's icon as a base64 PNG, drawn by the shell at the size Terrarium shows it.

use std::io;

use base64::Engine;
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::{
    BI_RGB, BITMAP, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, DeleteObject, GetDC, GetDIBits,
    GetObjectW, HGDIOBJ, ReleaseDC,
};
use windows::Win32::UI::Shell::{IShellItem, IShellItemImageFactory, SIIGBF_ICONONLY};
use windows::core::Interface;

const SIZE_PX: i32 = 64;

/// Straight alpha from the premultiplied BGRA the shell draws in.
fn rgba(bgra: &mut [u8]) {
    for pixel in bgra.as_chunks_mut::<4>().0 {
        let alpha = u16::from(pixel[3]);
        let straight = |value: u8| {
            (u16::from(value) * 255)
                .checked_div(alpha)
                .map_or(0, |value| value.min(255) as u8)
        };
        let (blue, green, red) = (pixel[0], pixel[1], pixel[2]);
        pixel[0] = straight(red);
        pixel[1] = straight(green);
        pixel[2] = straight(blue);
    }
}

fn encode(width: u32, height: u32, rgba: &[u8]) -> io::Result<String> {
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .and_then(|mut writer| writer.write_image_data(rgba))
        .map_err(io::Error::other)?;
    Ok(base64::engine::general_purpose::STANDARD.encode(png))
}

pub fn png(item: &IShellItem) -> io::Result<String> {
    let factory: IShellItemImageFactory = item.cast()?;
    // SAFETY: the bitmap is deleted below; the buffers match the sizes
    // GetObjectW and GetDIBits are told.
    unsafe {
        let bitmap = factory.GetImage(
            SIZE {
                cx: SIZE_PX,
                cy: SIZE_PX,
            },
            SIIGBF_ICONONLY,
        )?;
        let mut described = BITMAP::default();
        GetObjectW(
            HGDIOBJ(bitmap.0),
            size_of::<BITMAP>() as i32,
            Some((&raw mut described).cast()),
        );
        let (width, height) = (described.bmWidth, described.bmHeight);
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = vec![0u8; (width * height * 4) as usize];
        let screen = GetDC(None);
        let copied = GetDIBits(
            screen,
            bitmap,
            0,
            height as u32,
            Some(pixels.as_mut_ptr().cast()),
            &mut info,
            DIB_RGB_COLORS,
        );
        ReleaseDC(None, screen);
        let _ = DeleteObject(HGDIOBJ(bitmap.0));
        if copied == 0 {
            return Err(io::Error::other("The icon couldn't be read"));
        }
        rgba(&mut pixels);
        encode(width as u32, height as u32, &pixels)
    }
}
