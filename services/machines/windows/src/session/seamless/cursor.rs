//! The pointer's look, told to the desktop whenever Windows changes it: the
//! desktop's own pointer for the ones every desktop has, else the picture
//! the app drew.

use std::cell::Cell;

use base64::Engine;
use luft_machines::seamless::{Cursor, FromGuest};
use windows::Win32::Graphics::Gdi::{
    BI_RGB, BITMAP, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, DeleteObject, GetDC, GetDIBits,
    GetObjectW, HBITMAP, HGDIOBJ, ReleaseDC,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CURSOR_SHOWING, CURSORINFO, GetCursorInfo, GetIconInfo, HCURSOR, ICONINFO, IDC_APPSTARTING,
    IDC_ARROW, IDC_CROSS, IDC_HAND, IDC_HELP, IDC_IBEAM, IDC_NO, IDC_SIZEALL, IDC_SIZENESW,
    IDC_SIZENS, IDC_SIZENWSE, IDC_SIZEWE, IDC_WAIT, LoadCursorW,
};
use windows::core::PCWSTR;

use super::say;

const SHAPES: &[(PCWSTR, &str)] = &[
    (IDC_ARROW, "default"),
    (IDC_IBEAM, "text"),
    (IDC_HAND, "pointer"),
    (IDC_WAIT, "wait"),
    (IDC_APPSTARTING, "progress"),
    (IDC_CROSS, "crosshair"),
    (IDC_HELP, "help"),
    (IDC_NO, "not-allowed"),
    (IDC_SIZEALL, "move"),
    (IDC_SIZENS, "ns-resize"),
    (IDC_SIZEWE, "ew-resize"),
    (IDC_SIZENWSE, "nwse-resize"),
    (IDC_SIZENESW, "nesw-resize"),
];

thread_local! {
    static SHOWN: Cell<Option<isize>> = const { Cell::new(None) };
}

fn shape(cursor: HCURSOR) -> Option<&'static str> {
    SHAPES.iter().find_map(|(id, name)| {
        // SAFETY: loading a shared system cursor, which is never freed.
        let system = unsafe { LoadCursorW(None, *id) }.ok()?;
        (system == cursor).then_some(*name)
    })
}

/// A bitmap's pixels as top-down 32-bit BGRA, with its size.
fn pixels(bitmap: HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
    let mut described = BITMAP::default();
    // SAFETY: the buffers match the sizes GetObjectW and GetDIBits are told.
    unsafe {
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
        (copied != 0).then_some((width as u32, height as u32, pixels))
    }
}

/// Black and white cursors keep an AND mask over an XOR mask in one bitmap.
fn monochrome(width: u32, height: u32, masks: &[u8]) -> Vec<u8> {
    let half = (width * height * 4) as usize;
    let (and, xor) = masks.split_at(half);
    and.as_chunks::<4>()
        .0
        .iter()
        .zip(xor.as_chunks::<4>().0)
        .flat_map(|(and, xor)| match (and[0] != 0, xor[0] != 0) {
            (true, false) => [0, 0, 0, 0],
            (false, true) => [255, 255, 255, 255],
            _ => [0, 0, 0, 255],
        })
        .collect()
}

fn image(cursor: HCURSOR) -> Option<Cursor> {
    let mut info = ICONINFO::default();
    // SAFETY: the icon's bitmaps are deleted here after reading.
    unsafe { GetIconInfo(cursor.into(), &mut info).ok()? };
    let color = (!info.hbmColor.is_invalid())
        .then(|| pixels(info.hbmColor))
        .flatten();
    let mask = pixels(info.hbmMask);
    // SAFETY: both bitmaps came from GetIconInfo and are ours to delete.
    unsafe {
        let _ = DeleteObject(HGDIOBJ(info.hbmColor.0));
        let _ = DeleteObject(HGDIOBJ(info.hbmMask.0));
    }
    let (width, height, mut pixels) = match (color, mask) {
        (Some(color), Some((_, _, mask))) => {
            let (width, height, mut color) = color;
            if color.as_chunks::<4>().0.iter().all(|pixel| pixel[3] == 0) {
                for (pixel, mask) in color
                    .as_chunks_mut::<4>()
                    .0
                    .iter_mut()
                    .zip(mask.as_chunks::<4>().0)
                {
                    pixel[3] = if mask[0] == 0 { 255 } else { 0 };
                }
            }
            (width, height, color)
        }
        (None, Some((width, height, masks))) => {
            (width, height / 2, monochrome(width, height / 2, &masks))
        }
        _ => return None,
    };
    for pixel in pixels.as_chunks_mut::<4>().0 {
        let alpha = u16::from(pixel[3]);
        for channel in &mut pixel[..3] {
            *channel = (u16::from(*channel) * alpha / 255) as u8;
        }
    }
    Some(Cursor::Image {
        width,
        height,
        hot_x: info.xHotspot,
        hot_y: info.yHotspot,
        pixels: base64::engine::general_purpose::STANDARD.encode(pixels),
    })
}

pub fn changed() {
    let mut info = CURSORINFO {
        cbSize: size_of::<CURSORINFO>() as u32,
        ..Default::default()
    };
    // SAFETY: the struct's size is set as the call wants.
    if unsafe { GetCursorInfo(&mut info) }.is_err() {
        return;
    }
    let showing = info.flags.0 & CURSOR_SHOWING.0 != 0;
    let key = if showing { info.hCursor.0 as isize } else { 0 };
    if SHOWN.replace(Some(key)) == Some(key) {
        return;
    }
    let cursor = if showing {
        match shape(info.hCursor) {
            Some(name) => Cursor::Shape {
                name: name.to_owned(),
            },
            None => match image(info.hCursor) {
                Some(image) => image,
                None => return,
            },
        }
    } else {
        Cursor::Hidden
    };
    say(&FromGuest::Cursor { cursor });
}
